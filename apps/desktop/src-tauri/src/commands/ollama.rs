//! Talk to a local Ollama server: list models, check, generate and cancel. Only loopback,
//! private and link-local hosts are accepted; redirects are never followed and proxies are
//! ignored, so a request cannot leave the local network.
#![cfg_attr(
    not(test),
    deny(clippy::unwrap_used, clippy::expect_used, clippy::panic)
)]

use reqwest::{Client, RequestBuilder, StatusCode, Url};
use serde::{Deserialize, Serialize};
use specta::Type;
use std::collections::HashMap;
use std::net::IpAddr;
use std::sync::atomic::{AtomicU64, Ordering};
use std::sync::{Mutex, MutexGuard, PoisonError};
use std::time::Duration;
use tauri::State;
use thiserror::Error;

/// Timeout of the check and list calls.
pub const SHORT_TIMEOUT: Duration = Duration::from_secs(5);

/// Smallest and largest accepted generate timeout, in seconds.
pub const MIN_GENERATE_SECS: u32 = 10;
pub const MAX_GENERATE_SECS: u32 = 600;

/// Category of an Ollama failure.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize, Type)]
#[serde(rename_all = "camelCase")]
pub enum OllamaErrorKind {
    InvalidUrl,
    Unreachable,
    Timeout,
    ModelNotFound,
    Http,
    BadResponse,
    Cancelled,
}

/// An Ollama failure: serializes as `{"kind":"<kind>","message":"<text>"}`.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize, Type, Error)]
#[error("{kind:?}: {message}")]
pub struct OllamaError {
    pub kind: OllamaErrorKind,
    pub message: String,
}

impl OllamaError {
    fn new(kind: OllamaErrorKind, message: impl Into<String>) -> Self {
        Self {
            kind,
            message: message.into(),
        }
    }

    fn invalid_url(why: &str) -> Self {
        Self::new(
            OllamaErrorKind::InvalidUrl,
            format!("invalid Ollama URL: {why}"),
        )
    }

    fn cancelled() -> Self {
        Self::new(OllamaErrorKind::Cancelled, "the request was cancelled")
    }

    fn bad_response(why: &str) -> Self {
        Self::new(
            OllamaErrorKind::BadResponse,
            format!("unexpected reply from Ollama: {why}"),
        )
    }

    fn transport(e: reqwest::Error) -> Self {
        if e.is_timeout() {
            Self::new(OllamaErrorKind::Timeout, "Ollama did not answer in time")
        } else {
            Self::new(
                OllamaErrorKind::Unreachable,
                format!("cannot reach Ollama: {e}"),
            )
        }
    }
}

/// The server version.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize, Type)]
pub struct OllamaVersion {
    pub version: String,
}

/// An installed model.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Type)]
#[serde(rename_all = "camelCase")]
pub struct OllamaModel {
    pub name: String,
    // JS numbers are exact up to 2^53 bytes, far above any model size.
    #[specta(type = Option<specta_typescript::Number>)]
    pub size_bytes: Option<u64>,
}

fn allowed_ip(ip: IpAddr) -> bool {
    match ip {
        IpAddr::V4(v4) => v4.is_loopback() || v4.is_private() || v4.is_link_local(),
        IpAddr::V6(v6) => {
            let first = v6.segments()[0];
            v6.is_loopback() || (first & 0xfe00) == 0xfc00 || (first & 0xffc0) == 0xfe80
        }
    }
}

fn allowed_host(host: &str) -> bool {
    // The URL parser lowercases names and brackets IPv6 literals.
    let bare = host.trim_start_matches('[').trim_end_matches(']');
    match bare.parse::<IpAddr>() {
        Ok(ip) => allowed_ip(ip),
        Err(_) => {
            host == "localhost"
                || host
                    .strip_suffix(".local")
                    .is_some_and(|name| !name.is_empty() && !name.ends_with('.'))
        }
    }
}

/// Validate a user-entered base URL and reduce it to its origin (`scheme://host[:port]`).
pub fn validate_base_url(input: &str) -> Result<String, OllamaError> {
    let url = Url::parse(input.trim()).map_err(|_| OllamaError::invalid_url("cannot parse it"))?;
    if url.scheme() != "http" && url.scheme() != "https" {
        return Err(OllamaError::invalid_url("use http or https"));
    }
    if !url.username().is_empty() || url.password().is_some() {
        return Err(OllamaError::invalid_url("user names are not allowed"));
    }
    match url.host_str() {
        Some(host) if allowed_host(host) => Ok(url.origin().ascii_serialization()),
        _ => Err(OllamaError::invalid_url(
            "only local and private network hosts are allowed",
        )),
    }
}

/// The HTTP client: no redirects and no proxy.
pub fn http_client() -> Result<Client, OllamaError> {
    // reqwest is built without a bundled TLS provider and panics without one.
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        // An error only means another thread installed one first.
        // Deprecated only for lacking post-quantum suites; the other provider is not in the
        // lock file. tauri-plugin-updater installs the same one.
        #[allow(deprecated)]
        let provider = rustls::crypto::ring::default_provider();
        let _ = provider.install_default();
    }
    Client::builder()
        .redirect(reqwest::redirect::Policy::none())
        .no_proxy()
        .build()
        .map_err(|e| {
            OllamaError::new(
                OllamaErrorKind::Unreachable,
                format!("cannot create the HTTP client: {e}"),
            )
        })
}

/// The error for a non-2xx reply.
fn status_error(status: StatusCode, body: &[u8]) -> OllamaError {
    let detail = serde_json::from_slice::<serde_json::Value>(body)
        .ok()
        .and_then(|v| v.get("error")?.as_str().map(str::to_lowercase))
        .unwrap_or_default();
    let missing_model = detail.contains("model") && detail.contains("not found");
    if status == StatusCode::NOT_FOUND || missing_model {
        OllamaError::new(
            OllamaErrorKind::ModelNotFound,
            "the model was not found on the Ollama server",
        )
    } else {
        OllamaError::new(
            OllamaErrorKind::Http,
            format!("Ollama answered with HTTP status {}", status.as_u16()),
        )
    }
}

/// Send `request` and parse a 2xx reply as JSON.
async fn fetch_json<T: serde::de::DeserializeOwned>(
    request: RequestBuilder,
    timeout: Duration,
) -> Result<T, OllamaError> {
    let response = request
        .timeout(timeout)
        .send()
        .await
        .map_err(OllamaError::transport)?;
    let status = response.status();
    let body = response.bytes().await;
    if !status.is_success() {
        return Err(status_error(status, &body.unwrap_or_default()));
    }
    let body = body.map_err(OllamaError::transport)?;
    serde_json::from_slice(&body).map_err(|e| OllamaError::bad_response(&e.to_string()))
}

pub async fn check_impl(
    client: &Client,
    base_url: &str,
    timeout: Duration,
) -> Result<OllamaVersion, OllamaError> {
    let base = validate_base_url(base_url)?;
    fetch_json(client.get(format!("{base}/api/version")), timeout).await
}

#[derive(Deserialize)]
struct Tags {
    models: Vec<Tag>,
}

#[derive(Deserialize)]
struct Tag {
    name: String,
    size: Option<u64>,
}

pub async fn list_models_impl(
    client: &Client,
    base_url: &str,
    timeout: Duration,
) -> Result<Vec<OllamaModel>, OllamaError> {
    let base = validate_base_url(base_url)?;
    let tags: Tags = fetch_json(client.get(format!("{base}/api/tags")), timeout).await?;
    let mut models: Vec<OllamaModel> = tags
        .models
        .into_iter()
        .map(|t| OllamaModel {
            name: t.name,
            size_bytes: t.size,
        })
        .collect();
    models.sort_by(|a, b| a.name.cmp(&b.name));
    Ok(models)
}

#[derive(Deserialize)]
struct Generated {
    response: String,
}

type Abort = Box<dyn FnOnce() + Send>;

/// In-flight generate calls by request id.
#[derive(Default)]
pub struct OllamaRequests {
    // The number tells a finished call whether the entry is still its own.
    next: AtomicU64,
    running: Mutex<HashMap<String, (u64, Abort)>>,
}

impl OllamaRequests {
    fn running(&self) -> MutexGuard<'_, HashMap<String, (u64, Abort)>> {
        self.running.lock().unwrap_or_else(PoisonError::into_inner)
    }

    /// Whether a call with this id is in flight.
    pub fn is_running(&self, request_id: &str) -> bool {
        self.running().contains_key(request_id)
    }

    /// Abort the call with this id; no-op when there is none.
    pub fn cancel(&self, request_id: &str) {
        let entry = self.running().remove(request_id);
        if let Some((_, abort)) = entry {
            abort();
        }
    }
}

/// Run one generation. Reusing a running `request_id` cancels the earlier call.
pub async fn generate_impl(
    requests: &OllamaRequests,
    client: &Client,
    request_id: &str,
    base_url: &str,
    model: &str,
    prompt: &str,
    timeout: Duration,
) -> Result<String, OllamaError> {
    let base = validate_base_url(base_url)?;
    let body = serde_json::json!({ "model": model, "prompt": prompt, "stream": false });
    let request = client
        .post(format!("{base}/api/generate"))
        .header("content-type", "application/json")
        .body(body.to_string());
    let task = tauri::async_runtime::spawn(fetch_json::<Generated>(request, timeout));
    let handle = task.inner().abort_handle();
    let id = requests.next.fetch_add(1, Ordering::Relaxed);
    let previous = requests.running().insert(
        request_id.to_string(),
        (id, Box::new(move || handle.abort())),
    );
    if let Some((_, abort)) = previous {
        abort();
    }
    let joined = task.await;
    let still_registered = {
        let mut running = requests.running();
        let own = running.get(request_id).is_some_and(|(n, _)| *n == id);
        if own {
            running.remove(request_id);
        }
        own
    };
    match joined {
        Ok(result) => result.map(|g| g.response),
        Err(_) if !still_registered => Err(OllamaError::cancelled()),
        Err(e) => Err(OllamaError::bad_response(&e.to_string())),
    }
}

/// The generate timeout for a requested number of seconds.
pub fn generate_timeout(timeout_secs: u32) -> Duration {
    Duration::from_secs(u64::from(
        timeout_secs.clamp(MIN_GENERATE_SECS, MAX_GENERATE_SECS),
    ))
}

/// The version of the Ollama server at `base_url`.
#[tauri::command]
#[specta::specta]
pub async fn ollama_check(base_url: String) -> Result<OllamaVersion, OllamaError> {
    check_impl(&http_client()?, &base_url, SHORT_TIMEOUT).await
}

/// The installed models, sorted by name.
#[tauri::command]
#[specta::specta]
pub async fn ollama_list_models(base_url: String) -> Result<Vec<OllamaModel>, OllamaError> {
    list_models_impl(&http_client()?, &base_url, SHORT_TIMEOUT).await
}

/// Generate a reply to `prompt` with `model`.
#[tauri::command]
#[specta::specta]
pub async fn ollama_generate(
    requests: State<'_, OllamaRequests>,
    request_id: String,
    base_url: String,
    model: String,
    prompt: String,
    timeout_secs: u32,
) -> Result<String, OllamaError> {
    generate_impl(
        &requests,
        &http_client()?,
        &request_id,
        &base_url,
        &model,
        &prompt,
        generate_timeout(timeout_secs),
    )
    .await
}

/// Abort the in-flight generate with `request_id`, if any.
#[tauri::command(async)]
#[specta::specta]
pub fn ollama_cancel(requests: State<'_, OllamaRequests>, request_id: String) {
    requests.cancel(&request_id);
}

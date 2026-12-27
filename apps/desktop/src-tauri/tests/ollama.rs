//! Ollama commands against a std `TcpListener` stub on 127.0.0.1; no network.

// The module puts "ollama" in every test name, so `cargo test ollama` selects them.
mod ollama {
    use shir_lib::commands::ollama::*;
    use std::io::{Read, Write};
    use std::net::{TcpListener, TcpStream};
    use std::sync::mpsc::{channel, Receiver};
    use std::sync::Arc;
    use std::time::Duration;
    use tauri::async_runtime::{block_on, spawn};

    const LONG: Duration = Duration::from_secs(5);

    /// Read the head and the `content-length` body of one request.
    fn read_request(stream: &mut TcpStream) -> String {
        let mut data = Vec::new();
        let mut buf = [0u8; 4096];
        loop {
            let n = stream.read(&mut buf).unwrap_or(0);
            data.extend_from_slice(&buf[..n]);
            let text = String::from_utf8_lossy(&data).into_owned();
            if let Some((head, body)) = text.split_once("\r\n\r\n") {
                let want = head
                    .lines()
                    .filter_map(|l| {
                        l.to_ascii_lowercase()
                            .strip_prefix("content-length:")
                            .map(str::to_string)
                    })
                    .find_map(|v| v.trim().parse::<usize>().ok())
                    .unwrap_or(0);
                if body.len() >= want {
                    return text;
                }
            }
            if n == 0 {
                return text;
            }
        }
    }

    /// Serve one connection with `reply`; `None` holds the connection open without answering.
    /// Returns the base URL and the received request.
    fn stub(reply: Option<String>) -> (String, Receiver<String>) {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let (tx, rx) = channel();
        std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            let _ = tx.send(read_request(&mut stream));
            match reply {
                Some(reply) => {
                    let _ = stream.write_all(reply.as_bytes());
                }
                None => std::thread::sleep(Duration::from_secs(3)),
            }
        });
        (base, rx)
    }

    fn http(status: &str, extra: &str, body: &str) -> Option<String> {
        Some(format!(
            "HTTP/1.1 {status}\r\n{extra}content-length: {}\r\nconnection: close\r\n\r\n{body}",
            body.len()
        ))
    }

    fn ok(body: &str) -> Option<String> {
        http("200 OK", "", body)
    }

    fn generate(base: &str, timeout: Duration) -> Result<String, OllamaError> {
        let requests = OllamaRequests::default();
        let out = block_on(generate_impl(
            &requests,
            &http_client().unwrap(),
            "r",
            base,
            "m",
            "p",
            timeout,
        ));
        assert!(!requests.is_running("r"), "entry left behind");
        out
    }

    #[test]
    fn check_returns_the_version() {
        let (base, rx) = stub(ok(r#"{"version":"0.9.1"}"#));
        let v = block_on(check_impl(&http_client().unwrap(), &base, LONG)).unwrap();
        assert_eq!(v.version, "0.9.1");
        assert!(rx.recv().unwrap().starts_with("GET /api/version "));
    }

    #[test]
    fn list_models_is_sorted_by_name() {
        let (base, rx) = stub(ok(
            r#"{"models":[{"name":"qwen","size":7},{"name":"aya"}]}"#,
        ));
        let models = block_on(list_models_impl(&http_client().unwrap(), &base, LONG)).unwrap();
        let got: Vec<_> = models
            .iter()
            .map(|m| (m.name.as_str(), m.size_bytes))
            .collect();
        assert_eq!(got, [("aya", None), ("qwen", Some(7))]);
        assert!(rx.recv().unwrap().starts_with("GET /api/tags "));
    }

    #[test]
    fn generate_posts_the_prompt_and_returns_the_response() {
        let (base, rx) = stub(ok(r#"{"response":"שלום","done":true}"#));
        assert_eq!(
            generate(&format!("{base}/some/path/"), LONG).unwrap(),
            "שלום"
        );
        let request = rx.recv().unwrap();
        assert!(request.starts_with("POST /api/generate "), "{request}");
        let body: serde_json::Value =
            serde_json::from_str(request.split_once("\r\n\r\n").unwrap().1).unwrap();
        assert_eq!(
            body,
            serde_json::json!({"model": "m", "prompt": "p", "stream": false})
        );
    }

    #[test]
    fn error_replies_map_to_kinds() {
        use OllamaErrorKind::*;
        let cases = [
            (http("404 Not Found", "", ""), ModelNotFound),
            (
                http("400 Bad Request", "", r#"{"error":"model 'm' not found"}"#),
                ModelNotFound,
            ),
            (http("500 Internal Server Error", "", "boom"), Http),
            (ok("not json"), BadResponse),
            (ok(r#"{"done":true}"#), BadResponse),
        ];
        for (reply, kind) in cases {
            let (base, _rx) = stub(reply.clone());
            assert_eq!(generate(&base, LONG).unwrap_err().kind, kind, "{reply:?}");
        }
        // The same 404 on the version and tag paths is not about a model.
        let (base, _rx) = stub(http("404 Not Found", "", ""));
        let e = block_on(check_impl(&http_client().unwrap(), &base, LONG)).unwrap_err();
        assert_eq!(e.kind, NotOllama);
        let (base, _rx) = stub(http("404 Not Found", "", ""));
        let e = block_on(list_models_impl(&http_client().unwrap(), &base, LONG)).unwrap_err();
        assert_eq!(e.kind, NotOllama);
    }

    const MAX_BODY: usize = 8 * 1024 * 1024;

    fn check(base: &str) -> Result<OllamaVersion, OllamaError> {
        block_on(check_impl(&http_client().unwrap(), base, LONG))
    }

    fn list(base: &str) -> Result<Vec<OllamaModel>, OllamaError> {
        block_on(list_models_impl(&http_client().unwrap(), base, LONG))
    }

    #[test]
    fn version_and_tags_404_mean_not_ollama() {
        for body in ["", r#"{"error":"model 'm' not found"}"#] {
            let (base, _rx) = stub(http("404 Not Found", "", body));
            assert_eq!(check(&base).unwrap_err().kind, OllamaErrorKind::NotOllama);
            let (base, _rx) = stub(http("404 Not Found", "", body));
            assert_eq!(list(&base).unwrap_err().kind, OllamaErrorKind::NotOllama);
        }
        let wire = serde_json::to_value(OllamaErrorKind::NotOllama).unwrap();
        assert_eq!(wire, "notOllama");
    }

    #[test]
    fn generate_404_means_model_not_found() {
        let (base, _rx) = stub(http("404 Not Found", "", ""));
        let e = generate(&base, LONG).unwrap_err();
        assert_eq!(e.kind, OllamaErrorKind::ModelNotFound);
    }

    #[test]
    fn oversized_replies_are_refused() {
        let over = MAX_BODY + 1;
        // Only declared: the body never arrives, so the header alone must decide.
        let declared = |status: &str| {
            Some(format!(
                "HTTP/1.1 {status}\r\ncontent-length: {over}\r\nconnection: close\r\n\r\n"
            ))
        };
        // No length: the reply ends when the connection closes.
        let streamed = |status: &str| {
            Some(format!(
                "HTTP/1.1 {status}\r\nconnection: close\r\n\r\n{}",
                " ".repeat(over)
            ))
        };
        for reply in [
            declared("200 OK"),
            declared("500 Internal Server Error"),
            streamed("200 OK"),
            streamed("404 Not Found"),
        ] {
            let (base, _rx) = stub(reply);
            let e = check(&base).unwrap_err();
            assert_eq!(e.kind, OllamaErrorKind::BadResponse);
            assert_eq!(e.message, "reply too large");
        }
    }

    #[test]
    fn a_reply_of_exactly_the_limit_is_read() {
        let json = r#"{"version":"1"}"#;
        let body = format!("{json}{}", " ".repeat(MAX_BODY - json.len()));
        assert_eq!(body.len(), MAX_BODY);
        let (base, _rx) = stub(ok(&body));
        assert_eq!(check(&base).unwrap().version, "1");
    }

    #[test]
    fn resolved_addresses_must_be_local() {
        let local = "127.0.0.1:11434".parse().unwrap();
        let public = "8.8.8.8:11434".parse().unwrap();
        assert_eq!(check_resolved("evil.local", &[local]), Ok(()));
        for addrs in [vec![public], vec![local, public]] {
            let e = check_resolved("evil.local", &addrs).unwrap_err();
            assert_eq!(e.kind, OllamaErrorKind::InvalidUrl);
            assert!(e.message.contains("evil.local"), "{}", e.message);
            assert!(!e.message.contains("8.8.8.8"), "{}", e.message);
        }
        let e = check_resolved("evil.local", &[]).unwrap_err();
        assert_eq!(e.kind, OllamaErrorKind::Unreachable);
    }

    #[test]
    fn a_pinned_client_connects_only_through_the_given_addresses() {
        let (base, rx) = stub(ok(r#"{"version":"1"}"#));
        let addr: std::net::SocketAddr = base.strip_prefix("http://").unwrap().parse().unwrap();
        // `.invalid` never resolves, so only the pinned address can reach the stub.
        let client = pinned_to("pinned.invalid", &[addr]).unwrap();
        let url = format!("http://pinned.invalid:{}/api/version", addr.port());
        let response = block_on(client.get(url).send()).unwrap();
        assert!(response.status().is_success());
        assert!(rx.recv().unwrap().starts_with("GET /api/version "));
    }

    #[test]
    fn localhost_is_resolved_and_reaches_the_server() {
        let named = |base: String| base.replace("127.0.0.1", "localhost");
        let (base, _rx) = stub(ok(r#"{"version":"1"}"#));
        assert_eq!(check(&named(base)).unwrap().version, "1");
        let (base, _rx) = stub(ok(r#"{"models":[]}"#));
        assert_eq!(list(&named(base)).unwrap(), []);
        let (base, _rx) = stub(ok(r#"{"response":"hi"}"#));
        assert_eq!(generate(&named(base), LONG).unwrap(), "hi");
    }

    #[test]
    fn dropping_a_generate_call_unregisters_and_aborts_it() {
        let listener = TcpListener::bind("127.0.0.1:0").unwrap();
        let base = format!("http://{}", listener.local_addr().unwrap());
        let (got_tx, got_rx) = channel();
        let (closed_tx, closed_rx) = channel();
        std::thread::spawn(move || {
            let (mut stream, _) = listener.accept().unwrap();
            read_request(&mut stream);
            got_tx.send(()).unwrap();
            stream
                .set_read_timeout(Some(Duration::from_secs(2)))
                .unwrap();
            // Ok(0) is the client hanging up; a timeout is an error.
            let closed = matches!(stream.read(&mut [0u8; 1]), Ok(0));
            closed_tx.send(closed).unwrap();
        });
        let requests = Arc::new(OllamaRequests::default());
        let shared = requests.clone();
        let call = spawn(async move {
            let client = http_client()?;
            generate_impl(&shared, &client, "d", &base, "m", "p", LONG).await
        });
        got_rx.recv().unwrap();
        assert_eq!(requests.running_len(), 1);
        call.abort();
        assert!(block_on(call).is_err(), "the call was not dropped");
        assert_eq!(requests.running_len(), 0);
        assert!(closed_rx.recv().unwrap(), "the HTTP task kept running");
    }

    #[test]
    fn http_error_message_carries_the_status() {
        let (base, _rx) = stub(http("500 Internal Server Error", "", ""));
        let e = block_on(check_impl(&http_client().unwrap(), &base, LONG)).unwrap_err();
        assert_eq!(e.kind, OllamaErrorKind::Http);
        assert!(e.message.contains("500"), "{}", e.message);
    }

    #[test]
    fn redirects_are_not_followed() {
        let (base, _rx) = stub(http("302 Found", "location: http://example.com/\r\n", ""));
        let e = generate(&base, LONG).unwrap_err();
        assert_eq!(e.kind, OllamaErrorKind::Http);
        assert!(e.message.contains("302"), "{}", e.message);
    }

    #[test]
    fn silent_server_times_out() {
        let (base, _rx) = stub(None);
        let e = generate(&base, Duration::from_millis(200)).unwrap_err();
        assert_eq!(e.kind, OllamaErrorKind::Timeout);
    }

    #[test]
    fn closed_port_is_unreachable() {
        let port = TcpListener::bind("127.0.0.1:0")
            .unwrap()
            .local_addr()
            .unwrap()
            .port();
        let e = generate(&format!("http://127.0.0.1:{port}"), LONG).unwrap_err();
        assert_eq!(e.kind, OllamaErrorKind::Unreachable);
    }

    #[test]
    fn cancel_aborts_only_its_own_request() {
        let (base_a, rx_a) = stub(None);
        let (base_b, rx_b) = stub(None);
        let requests = Arc::new(OllamaRequests::default());
        let start = |id: &'static str, base: String| {
            let requests = requests.clone();
            spawn(async move {
                let client = http_client()?;
                generate_impl(
                    &requests,
                    &client,
                    id,
                    &base,
                    "m",
                    "p",
                    Duration::from_secs(1),
                )
                .await
            })
        };
        let a = start("a", base_a);
        let b = start("b", base_b);
        rx_a.recv().unwrap();
        rx_b.recv().unwrap();
        requests.cancel("unknown");
        requests.cancel("a");
        assert_eq!(
            block_on(a).unwrap().unwrap_err().kind,
            OllamaErrorKind::Cancelled
        );
        assert!(requests.is_running("b"));
        assert_eq!(
            block_on(b).unwrap().unwrap_err().kind,
            OllamaErrorKind::Timeout
        );
        assert!(!requests.is_running("a") && !requests.is_running("b"));
    }

    #[test]
    fn reusing_a_running_id_cancels_the_earlier_call() {
        let (base_a, rx_a) = stub(None);
        let (base_b, _rx_b) = stub(ok(r#"{"response":"second"}"#));
        let requests = Arc::new(OllamaRequests::default());
        let start = |base: String| {
            let requests = requests.clone();
            spawn(async move {
                let client = http_client()?;
                generate_impl(&requests, &client, "x", &base, "m", "p", LONG).await
            })
        };
        let a = start(base_a);
        rx_a.recv().unwrap();
        let b = start(base_b);
        assert_eq!(
            block_on(a).unwrap().unwrap_err().kind,
            OllamaErrorKind::Cancelled
        );
        assert_eq!(block_on(b).unwrap().unwrap(), "second");
    }

    #[test]
    fn generate_timeout_is_clamped() {
        assert_eq!(generate_timeout(0), Duration::from_secs(10));
        assert_eq!(generate_timeout(120), Duration::from_secs(120));
        assert_eq!(generate_timeout(u32::MAX), Duration::from_secs(600));
    }

    #[test]
    fn local_urls_are_normalised_to_the_origin() {
        for (input, origin) in [
            ("http://localhost:11434", "http://localhost:11434"),
            (
                " HTTP://LocalHost:11434/api/?q=1#f ",
                "http://localhost:11434",
            ),
            ("https://studio.local/", "https://studio.local"),
            ("http://127.0.0.1", "http://127.0.0.1"),
            ("http://127.200.3.4:1", "http://127.200.3.4:1"),
            ("http://10.0.0.5", "http://10.0.0.5"),
            ("http://172.16.0.1", "http://172.16.0.1"),
            ("http://172.31.255.254", "http://172.31.255.254"),
            ("http://192.168.1.20:11434/", "http://192.168.1.20:11434"),
            ("http://169.254.1.1", "http://169.254.1.1"),
            ("http://[::1]:11434", "http://[::1]:11434"),
            ("http://[fc00::1]", "http://[fc00::1]"),
            ("http://[fdab::1]", "http://[fdab::1]"),
            ("http://[fe80::1]", "http://[fe80::1]"),
            ("http://[febf::1]", "http://[febf::1]"),
        ] {
            assert_eq!(validate_base_url(input).as_deref(), Ok(origin), "{input}");
        }
    }

    #[test]
    fn other_urls_are_rejected_before_connecting() {
        for input in [
            "",
            "localhost:11434",
            "ftp://localhost",
            "file:///etc/passwd",
            "http://",
            "http://example.com",
            "http://localhost.example.com",
            "http://local",
            "http://.local",
            "http://evil.local.example.com",
            "http://8.8.8.8",
            "http://0.0.0.0",
            "http://172.15.0.1",
            "http://172.32.0.1",
            "http://192.169.0.1",
            "http://[::]",
            "http://[2001:db8::1]",
            "http://[fec0::1]",
            "http://[::ffff:8.8.8.8]",
            "http://user@localhost",
            "http://user:pw@127.0.0.1",
            "http://localhost@example.com",
            "http://127.0.0.1.example.com",
        ] {
            let e = validate_base_url(input).expect_err(input);
            assert_eq!(e.kind, OllamaErrorKind::InvalidUrl, "{input}");
            assert_eq!(generate(input, LONG).unwrap_err(), e, "{input}");
        }
    }
}

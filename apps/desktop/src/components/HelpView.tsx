import { Fragment, useEffect, useId, useRef, useState } from "react";
import { searchTopics } from "../help/search";
import { HELP_TOPICS, type HelpBlock } from "../help/topics";
import { useLocale, useT } from "../i18n";
import { SHORTCUTS } from "../shortcuts";
import { EmptyState } from "./EmptyState";
import styles from "./HelpView.module.css";

export interface HelpViewProps {
  onStartTour(): void;
  initialTopic?: string;
}

/** Text with backtick-quoted tokens kept as left-to-right runs. */
function Rich({ text }: { text: string }) {
  return text.split("`").map((part, i) =>
    i % 2 === 1 ? (
      <bdi key={i} dir="ltr" className={styles.token}>
        {part}
      </bdi>
    ) : (
      <Fragment key={i}>{part}</Fragment>
    ),
  );
}

function Block({ block }: { block: HelpBlock }) {
  const t = useT();
  switch (block.kind) {
    case "steps":
      return (
        <ol>
          {block.items.map((item) => (
            <li key={item}>
              <Rich text={item} />
            </li>
          ))}
        </ol>
      );
    case "tip":
      return (
        <aside role="note" className={styles.tip}>
          <Rich text={block.text} />
        </aside>
      );
    case "shortcut": {
      const shortcut = SHORTCUTS.find((s) => s.id === block.id)!;
      return (
        <p className={styles.shortcut}>
          <span>{t(shortcut.labelKey)}</span>
          {shortcut.keys.map((k) => (
            <kbd key={k}>
              <bdi dir="ltr">{k}</bdi>
            </kbd>
          ))}
        </p>
      );
    }
    case "paragraph":
      return (
        <p>
          <Rich text={block.text} />
        </p>
      );
  }
}

/** The Help page. */
export function HelpView({ onStartTour, initialTopic }: HelpViewProps) {
  const t = useT();
  const { locale } = useLocale();
  const listId = useId();
  const [query, setQuery] = useState("");
  const [selected, setSelected] = useState(initialTopic);
  const [seenInitial, setSeenInitial] = useState(initialTopic);
  const [focusRequest, setFocusRequest] = useState(0);
  const heading = useRef<HTMLHeadingElement>(null);

  if (initialTopic !== seenInitial) {
    setSeenInitial(initialTopic);
    setSelected(initialTopic);
  }

  useEffect(() => {
    if (focusRequest > 0) heading.current?.focus();
  }, [focusRequest]);

  const results = searchTopics(HELP_TOPICS, query, locale);
  const topic = HELP_TOPICS.find((x) => x.id === selected) ?? HELP_TOPICS[0]!;

  return (
    <div className={styles.view} data-testid="help-view" data-ui-chrome>
      <header className={styles.header}>
        <h1>{t("helpTitle")}</h1>
        <button
          type="button"
          data-testid="help-start-tour"
          onClick={onStartTour}
        >
          {t("helpStartTour")}
        </button>
      </header>
      <div className={styles.panes}>
        <div className={styles.side}>
          <input
            type="search"
            dir="auto"
            data-testid="help-search"
            aria-label={t("helpSearchLabel")}
            aria-controls={listId}
            placeholder={t("helpSearchPlaceholder")}
            value={query}
            onChange={(e) => setQuery(e.target.value)}
          />
          <p aria-live="polite" className={styles.count}>
            {t("helpResultsCount", { total: results.length })}
          </p>
          <nav id={listId} aria-label={t("helpTopics")}>
            {results.length === 0 ? (
              <EmptyState
                title={t("helpNoResults")}
                actions={[
                  { label: t("emptyClearSearch"), onClick: () => setQuery("") },
                ]}
              />
            ) : (
              <ul className={styles.topics}>
                {results.map((item) => (
                  <li key={item.id}>
                    <button
                      type="button"
                      data-testid="help-topic"
                      aria-current={item.id === topic.id ? "true" : undefined}
                      onClick={() => {
                        setSelected(item.id);
                        setFocusRequest((n) => n + 1);
                      }}
                    >
                      {item.title[locale]}
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </nav>
        </div>
        <article className={styles.article} data-testid="help-article">
          <h2 ref={heading} tabIndex={-1}>
            {topic.title[locale]}
          </h2>
          {topic.body[locale].map((block, i) => (
            <Block key={`${topic.id}-${i}`} block={block} />
          ))}
        </article>
      </div>
    </div>
  );
}

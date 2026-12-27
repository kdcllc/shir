import styles from "./EmptyState.module.css";

export interface EmptyStateProps {
  title: string;
  body?: string;
  actions?: { label: string; onClick(): void; testId?: string }[];
  testId?: string;
}

/** A polite status region explaining why a list or pane is empty. */
export function EmptyState({ title, body, actions, testId }: EmptyStateProps) {
  return (
    <div className={styles.empty} role="status" data-testid={testId}>
      <p className={styles.title}>{title}</p>
      {body !== undefined && <p className={styles.body}>{body}</p>}
      {actions !== undefined && actions.length > 0 && (
        <div className={styles.actions}>
          {actions.map((action) => (
            <button
              key={action.label}
              type="button"
              data-testid={action.testId}
              onClick={action.onClick}
            >
              {action.label}
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

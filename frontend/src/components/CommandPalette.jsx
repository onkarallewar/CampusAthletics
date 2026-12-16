import { useEffect, useMemo, useRef, useState } from "react";
import { Check, Search } from "lucide-react";

function CommandPaletteInner({ onClose, commands }) {
  const [query, setQuery] = useState("");
  const [activeIndex, setActiveIndex] = useState(0);
  const inputRef = useRef(null);

  useEffect(() => {
    inputRef.current?.focus();
  }, []);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return commands;
    return commands.filter((cmd) => {
      const haystack = `${cmd.label} ${cmd.group} ${cmd.keywords || ""} ${
        cmd.description || ""
      }`.toLowerCase();
      return haystack.includes(q);
    });
  }, [commands, query]);

  const safeActiveIndex =
    filtered.length === 0 ? 0 : Math.min(activeIndex, filtered.length - 1);

  const grouped = useMemo(() => {
    const groups = [];
    const indexByGroup = new Map();

    filtered.forEach((cmd, flatIndex) => {
      if (!indexByGroup.has(cmd.group)) {
        indexByGroup.set(cmd.group, groups.length);
        groups.push({ group: cmd.group, items: [] });
      }
      groups[indexByGroup.get(cmd.group)].items.push({ ...cmd, flatIndex });
    });

    return groups;
  }, [filtered]);

  const runCommand = (cmd) => {
    if (!cmd || cmd.disabled) return;
    onClose();
    cmd.action();
  };

  const handleKeyDown = (event) => {
    if (event.key === "Escape") {
      event.preventDefault();
      onClose();
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex((safeActiveIndex + 1) % filtered.length);
      }
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      if (filtered.length > 0) {
        setActiveIndex(
          (safeActiveIndex - 1 + filtered.length) % filtered.length
        );
      }
      return;
    }

    if (event.key === "Enter" && filtered[safeActiveIndex]) {
      event.preventDefault();
      runCommand(filtered[safeActiveIndex]);
    }
  };

  return (
    <div
      className="cmdk-backdrop"
      role="presentation"
      onClick={onClose}
    >
      <div
        className="cmdk-dialog"
        role="dialog"
        aria-modal="true"
        aria-label="Command palette"
        onClick={(event) => event.stopPropagation()}
        onKeyDown={handleKeyDown}
      >
        <div className="cmdk-input-row">
          <Search size={15} className="cmdk-search-icon" aria-hidden="true" />
          <input
            ref={inputRef}
            type="text"
            className="cmdk-input"
            value={query}
            onChange={(event) => {
              setQuery(event.target.value);
              setActiveIndex(0);
            }}
            placeholder="Run a demo scenario, switch view, or change division..."
            aria-label="Filter commands"
          />
          <kbd className="cmdk-esc-key">Esc</kbd>
        </div>

        <div className="cmdk-list" role="listbox">
          {grouped.length === 0 ? (
            <div className="cmdk-empty">
              No matching commands for &ldquo;{query}&rdquo;.
            </div>
          ) : (
            grouped.map((section) => (
              <div key={section.group} className="cmdk-group">
                <div className="cmdk-group-label">{section.group}</div>
                {section.items.map((cmd) => {
                  const IconComponent = cmd.icon;
                  const isActive = cmd.flatIndex === safeActiveIndex;
                  return (
                    <button
                      key={cmd.id}
                      type="button"
                      role="option"
                      aria-selected={isActive}
                      disabled={cmd.disabled}
                      className={`cmdk-item ${isActive ? "active" : ""}`}
                      onMouseEnter={() => setActiveIndex(cmd.flatIndex)}
                      onClick={() => runCommand(cmd)}
                    >
                      <span className="cmdk-item-left">
                        {IconComponent && (
                          <span className="cmdk-item-icon" aria-hidden="true">
                            <IconComponent size={14} />
                          </span>
                        )}
                        <span className="cmdk-item-text">
                          <span className="cmdk-item-label">{cmd.label}</span>
                          {cmd.description && (
                            <span className="cmdk-item-desc">
                              {cmd.description}
                            </span>
                          )}
                        </span>
                      </span>

                      <span className="cmdk-item-right">
                        {cmd.completed && (
                          <span className="cmdk-done-tag">
                            <Check size={11} />
                            Done
                          </span>
                        )}
                        {cmd.shortcut && (
                          <kbd className="cmdk-kbd">{cmd.shortcut}</kbd>
                        )}
                      </span>
                    </button>
                  );
                })}
              </div>
            ))
          )}
        </div>

        <div className="cmdk-footer">
          <span>↑↓ Navigate</span>
          <span>↵ Run</span>
          <span>Esc Close</span>
        </div>
      </div>
    </div>
  );
}

export function CommandPalette({ open, onClose, commands }) {
  if (!open) return null;
  return <CommandPaletteInner onClose={onClose} commands={commands} />;
}

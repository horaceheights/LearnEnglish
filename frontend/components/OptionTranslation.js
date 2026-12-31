"use client";

const FONT = { fontFamily: "inherit", fontSize: 15, fontWeight: 700, lineHeight: 1.25 };

/** Room under an answer phrase for its Spanish, kept from the start so nothing moves when it opens. */
export function OptionTranslationSpace({ options }) {
  const longest = options.map(option => option.spanish_translation?.trim() || "").sort((a, b) => b.length - a.length)[0];
  return <span aria-hidden="true" data-option-translation-space
    style={{ ...FONT, display: "block", marginTop: 4, minHeight: 28, visibility: "hidden" }}>{longest}</span>;
}

/**
 * The translate icon inside an answer tile, under its phrase (user decision 2026-12-31). The Spanish takes
 * its place, `inset` px narrower than the tile so it wraps like the space kept for it. It lies beside the answer button, not in it, so a tap here never answers.
 */
export function OptionTranslation({ option, visible, onShow, bottom, inset }) {
  return <button type="button" data-option-translate aria-label={`Traducir: ${option.label || ""}`} onClick={() => onShow(option.id)}
    style={{ ...FONT, position: "absolute", bottom, left: "50%", transform: "translateX(-50%)", zIndex: 1, display: "inline-flex",
      alignItems: "center", justifyContent: "center", minHeight: 28, minWidth: 44, width: "max-content", maxWidth: `calc(100% - ${inset}px)`,
      padding: visible ? 0 : "0 12px", borderRadius: 14, cursor: "pointer", color: "#176b5d",
      background: visible ? "transparent" : "#eef7f4", border: `1px solid ${visible ? "transparent" : "#9fcfc2"}` }}>
    {visible ? <span data-option-translation aria-live="polite">{option.spanish_translation?.trim()}</span>
      : <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18">
        <path d="M4 5h9M8.5 3v2M6 5c0 4 3 7 6 8M11 5c-1 4-4 7-7 8" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
        <path d="M13 21l4-10 4 10M14.5 17.5h5" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" />
      </svg>}
  </button>;
}

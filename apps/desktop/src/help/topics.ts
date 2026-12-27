/**
 * Bilingual help content (decision D2). Latin tokens that must stay in one
 * left-to-right run (keys, commands, URLs, extensions) are written between
 * backticks; the view renders them as `<bdi dir="ltr">`.
 */
import type { ShortcutId } from "../shortcuts";

export type HelpBlock =
  | { kind: "paragraph"; text: string }
  | { kind: "steps"; items: string[] }
  | { kind: "tip"; text: string }
  | { kind: "shortcut"; id: ShortcutId };

export interface HelpTopic {
  id: string;
  title: { en: string; he: string };
  keywords: { en: string[]; he: string[] };
  body: { en: HelpBlock[]; he: HelpBlock[] };
}

const p = (text: string): HelpBlock => ({ kind: "paragraph", text });
const steps = (...items: string[]): HelpBlock => ({ kind: "steps", items });
const tip = (text: string): HelpBlock => ({ kind: "tip", text });
const key = (id: ShortcutId): HelpBlock => ({ kind: "shortcut", id });

export const HELP_TOPICS: readonly HelpTopic[] = [
  {
    id: "getting-started",
    title: { en: "Getting started", he: "צעדים ראשונים" },
    keywords: {
      en: ["start", "new", "library", "language", "theme"],
      he: ["התחלה", "ספרייה", "שפה", "ערכת נושא"],
    },
    body: {
      en: [
        p(
          "Shir is an offline manager for Hebrew and English guitar chord songs. The first time it runs, the library holds a few sample songs.",
        ),
        steps(
          "Choose a song in the list to open its chord sheet.",
          "Use Transpose and Capo above the sheet to change how you play it. The stored song does not change.",
          "Add your own songs with New song, Open files… or Import with AI.",
        ),
        tip(
          "The navigation bar switches between Songs, Setlists, Settings and Help. The `עב` / `EN` buttons change the interface language.",
        ),
      ],
      he: [
        p(
          "Shir מנהלת שירים עם אקורדים לגיטרה, בעברית ובאנגלית, ועובדת בלי אינטרנט. בהפעלה הראשונה יש בספרייה כמה שירים לדוגמה.",
        ),
        steps(
          "לבחור שיר מהרשימה כדי לפתוח את דף האקורדים.",
          "להשתמש בטרנספוז ובקאפו שמעל הדף כדי לשנות את הנגינה. השיר השמור לא משתנה.",
          "להוסיף שירים באמצעות „שיר חדש”, „לפתוח קבצים…” או „ייבוא באמצעות בינה מלאכותית”.",
        ),
        tip(
          "בסרגל הניווט עוברים בין שירים, רשימות שירים, הגדרות ועזרה. הכפתורים `עב` / `EN` מחליפים את שפת הממשק.",
        ),
      ],
    },
  },
  {
    id: "search",
    title: { en: "Searching songs", he: "חיפוש שירים" },
    keywords: {
      en: ["find", "niqqud", "filter", "sort"],
      he: ["מציאה", "ניקוד", "סינון", "מיון"],
    },
    body: {
      en: [
        p(
          "The search box matches title, artist and lyrics. Hebrew vowel marks (niqqud) are ignored, so a word is found with or without them.",
        ),
        steps(
          "Type in the search box. Press `Esc` to clear it.",
          "Filter the library by language: All, Hebrew, English or Mixed.",
          "Sort the library by title, artist or last update. Search results stay in order of relevance.",
        ),
        key("focusSearch"),
      ],
      he: [
        p(
          "תיבת החיפוש מחפשת בשם השיר, באמן ובמילים. הניקוד לא משפיע, כך שמילה נמצאת גם עם ניקוד וגם בלעדיו.",
        ),
        steps(
          "להקליד בתיבת החיפוש. המקש `Esc` מנקה אותה.",
          "לסנן את הספרייה לפי שפה: הכול, עברית, אנגלית או מעורב.",
          "למיין את הספרייה לפי שם, אמן או עדכון אחרון. תוצאות החיפוש נשארות לפי רלוונטיות.",
        ),
        key("focusSearch"),
      ],
    },
  },
  {
    id: "editing",
    title: { en: "Editing a song", he: "עריכת שיר" },
    keywords: {
      en: ["chords", "visual", "source", "ChordPro", "section", "undo"],
      he: ["אקורדים", "חזותי", "מקור", "קטע", "ביטול"],
    },
    body: {
      en: [
        p(
          "Press Edit on an open song. The editor has two tabs, Visual and Source, that edit the same ChordPro text.",
        ),
        steps(
          "In Visual, click a position in a lyric line to add a chord there.",
          "Click a chord to change, move or remove it.",
          "Press `F2` or double-click a row to edit its lyrics.",
          "Use Add section for a verse, chorus or bridge.",
          "Press Save to keep the changes.",
        ),
        tip(
          "`Ctrl+Z` undoes and `Ctrl+Y` redoes. In Source you can also paste chords written above lyrics and press Convert.",
        ),
      ],
      he: [
        p(
          "לוחצים על „לערוך” בשיר פתוח. לעורך יש שתי לשוניות, „חזותי” ו„מקור”, ושתיהן עורכות את אותו טקסט `ChordPro`.",
        ),
        steps(
          "בלשונית „חזותי” ללחוץ על מקום בשורת מילים כדי להוסיף שם אקורד.",
          "ללחוץ על אקורד כדי לשנות, להזיז או להסיר אותו.",
          "ללחוץ `F2` או ללחוץ פעמיים על שורה כדי לערוך את המילים.",
          "להשתמש ב„להוסיף קטע” לבית, לפזמון או לגשר.",
          "ללחוץ „לשמור” כדי לשמור את השינויים.",
        ),
        tip(
          "`Ctrl+Z` מבטל ו־`Ctrl+Y` מחזיר. בלשונית „מקור” אפשר גם להדביק אקורדים שכתובים מעל המילים וללחוץ „להמיר”.",
        ),
      ],
    },
  },
  {
    id: "import",
    title: {
      en: "Importing files and documents",
      he: "ייבוא קבצים ומסמכים",
    },
    keywords: {
      en: ["open", "Word", "PDF", "docx", "txt", "alignment"],
      he: ["פתיחה", "מסמך", "קובץ", "יישור"],
    },
    body: {
      en: [
        p(
          "Open files… reads `.cho`, `.chopro`, `.chordpro` and `.txt` files, and `.docx`, `.odt`, `.rtf` and text PDF documents.",
        ),
        steps(
          "Press Open files… and choose one or more files.",
          "Documents, and text files with right-to-left chords, open in the editor for review.",
          "If Hebrew chords sit in the wrong places, press Flip alignment.",
          "Press Save to keep a reviewed song, or Cancel to skip it.",
        ),
        tip(
          "A scanned PDF has no text. Attach it to a chat AI through Import with AI instead.",
        ),
      ],
      he: [
        p(
          "„לפתוח קבצים…” קורא קבצי `.cho`, `.chopro`, `.chordpro` ו־`.txt`, ומסמכי `.docx`, `.odt`, `.rtf` ו־PDF עם טקסט.",
        ),
        steps(
          "ללחוץ „לפתוח קבצים…” ולבחור קובץ אחד או יותר.",
          "מסמכים, וקבצי טקסט עם אקורדים מימין לשמאל, נפתחים בעורך לבדיקה.",
          "אם אקורדים בשיר בעברית נמצאים במקום הלא נכון, ללחוץ „להפוך יישור”.",
          "ללחוץ „לשמור” כדי לשמור שיר שנבדק, או „ביטול” כדי לדלג עליו.",
        ),
        tip(
          "ב־PDF סרוק אין טקסט. אפשר לצרף אותו לצ'אט בינה מלאכותית דרך „ייבוא באמצעות בינה מלאכותית”.",
        ),
      ],
    },
  },
  {
    id: "ai-import",
    title: {
      en: "Import with AI",
      he: "ייבוא באמצעות בינה מלאכותית",
    },
    keywords: {
      en: ["AI", "prompt", "chat", "local model", "scan", "image"],
      he: ["בינה מלאכותית", "הנחיה", "צ'אט", "מודל מקומי", "סריקה", "תמונה"],
    },
    body: {
      en: [
        p(
          "Import with AI builds a prompt and reads the reply back as songs. Nothing is saved until you press Save on each song.",
        ),
        steps(
          "Choose to attach the file in the AI chat yourself, or to extract the text from a document.",
          "Press Copy prompt and paste it into any chat AI.",
          "Paste the reply back and press Read songs.",
          "Review the songs in the editor and save the ones you want.",
        ),
        p(
          "With a local model chosen in Settings, you can instead press Run with local model when the document text was extracted. The reply fills in by itself, and you can press Stop while it runs.",
        ),
      ],
      he: [
        p(
          "הייבוא בונה הנחיה וקורא את התשובה בתור שירים. שום דבר לא נשמר עד שלוחצים „לשמור” על כל שיר.",
        ),
        steps(
          "לבחור אם לצרף את הקובץ לצ'אט בעצמך, או לחלץ את הטקסט ממסמך.",
          "ללחוץ „להעתיק את ההנחיה” ולהדביק אותה בצ'אט בינה מלאכותית.",
          "להדביק כאן את התשובה וללחוץ „לזהות שירים”.",
          "לבדוק את השירים בעורך ולשמור את הרצויים.",
        ),
        p(
          "אם נבחר מודל מקומי בהגדרות, וטקסט המסמך חולץ, אפשר במקום זאת ללחוץ „להריץ במודל מקומי”. התשובה מתמלאת לבד, ואפשר ללחוץ „לעצור” בזמן ההרצה.",
        ),
      ],
    },
  },
  {
    id: "ollama",
    title: { en: "Setting up Ollama", he: "הגדרת Ollama" },
    keywords: {
      en: ["ollama", "local model", "offline", "timeout", "not running"],
      he: ["מודל מקומי", "התקנה", "זמן המתנה", "לא פועל"],
    },
    body: {
      en: [
        p(
          "Ollama runs AI models on your own computer or local network, so Import with AI can work without a chat website.",
        ),
        steps(
          "Install Ollama from `https://ollama.com`.",
          "Download a model, for example with `ollama pull llama3.2`.",
          "Open Settings, then AI. The default server URL is `http://localhost:11434`. Only addresses on this computer or your local network are allowed.",
          "Press Test connection, then Refresh models, and choose a model.",
        ),
        p(
          "When you open Settings, then AI, Shir quietly asks the address for its installed models; it shows an error only after you press Test connection or Refresh models. If the address answers but is not an Ollama server, Settings says so.",
        ),
        p(
          "A local run needs the song's text, not only an attached file. In Import with AI, extract the text from a document to run it with a local model.",
        ),
        p(
          "Not running: start Ollama (for example with `ollama serve`) and test the connection again.",
        ),
        p(
          "Timeout: raise the request timeout in Settings, or choose a smaller model. No models listed: run `ollama pull llama3.2`.",
        ),
      ],
      he: [
        p(
          "Ollama מריצה מודלים של בינה מלאכותית במחשב שלך או ברשת המקומית, כך שהייבוא עובד בלי אתר צ'אט.",
        ),
        steps(
          "להתקין את Ollama מהכתובת `https://ollama.com`.",
          "להוריד מודל, למשל באמצעות `ollama pull llama3.2`.",
          "לפתוח „הגדרות” ואז „בינה מלאכותית”. כתובת ברירת המחדל של השרת היא `http://localhost:11434`. מותרות רק כתובות במחשב הזה או ברשת המקומית.",
          "ללחוץ „לבדוק חיבור”, אחר כך „לרענן את רשימת המודלים”, ולבחור מודל.",
        ),
        p(
          "כשפותחים „הגדרות” ואז „בינה מלאכותית”, שיר בודק בשקט אילו מודלים מותקנים בכתובת; שגיאה מוצגת רק אחרי לחיצה על „לבדוק חיבור” או „לרענן את רשימת המודלים”. אם הכתובת עונה אבל זה לא שרת Ollama, ההגדרות מציינות זאת.",
        ),
        p(
          "להרצה מקומית צריך את טקסט השיר, ולא רק קובץ מצורף. בייבוא באמצעות בינה מלאכותית יש לחלץ את הטקסט ממסמך כדי להריץ אותו במודל מקומי.",
        ),
        p(
          "השרת לא פועל: להפעיל את Ollama (למשל באמצעות `ollama serve`) ולבדוק את החיבור שוב.",
        ),
        p(
          "חריגה מזמן ההמתנה: להגדיל את זמן ההמתנה המרבי בהגדרות, או לבחור מודל קטן יותר. אין מודלים ברשימה: להריץ `ollama pull llama3.2`.",
        ),
      ],
    },
  },
  {
    id: "setlists",
    title: { en: "Setlists", he: "רשימות שירים" },
    keywords: {
      en: ["setlist", "order", "performance", "playlist"],
      he: ["הופעה", "סדר", "רשימה"],
    },
    body: {
      en: [
        p(
          "A setlist is a named, ordered list of songs. Each entry keeps its own transpose and capo.",
        ),
        steps(
          "Open Setlists and create a list.",
          "Add the open song with Add to setlist, or choose several songs with Select.",
          "Reorder or remove entries, and open an entry to play it at its transpose and capo.",
        ),
        tip("A setlist can be renamed, duplicated or deleted."),
      ],
      he: [
        p(
          "רשימת שירים היא רשימה עם שם ובסדר קבוע. לכל שיר ברשימה נשמרים טרנספוז וקאפו משלו.",
        ),
        steps(
          "לפתוח את „רשימות שירים” וליצור רשימה.",
          "להוסיף את השיר הפתוח עם „להוסיף לרשימת שירים”, או לבחור כמה שירים עם „לבחור”.",
          "לשנות את הסדר או להסיר שירים, ולפתוח שיר כדי לנגן אותו עם הטרנספוז והקאפו שלו.",
        ),
        tip("אפשר לשנות שם לרשימה, לשכפל אותה או למחוק אותה."),
      ],
    },
  },
  {
    id: "print-export",
    title: { en: "Printing and export", he: "הדפסה וייצוא" },
    keywords: {
      en: ["print", "PDF", "Word", "export", "save"],
      he: ["מדפסת", "PDF", "Word", "שמירה"],
    },
    body: {
      en: [
        p(
          "You can print the open song or an open setlist, or export it. A setlist gets a cover page and one song per page, at the chosen transpose and capo.",
        ),
        steps(
          "Press Print to open the print dialog.",
          "Press Export PDF and choose Save as PDF in that dialog.",
          "Press Export Word to save a `.docx` file.",
        ),
        tip(
          "Chord diagrams are printed when their strip is shown. Word export does not include them.",
        ),
      ],
      he: [
        p(
          "אפשר להדפיס או לייצא את השיר הפתוח או רשימת שירים פתוחה. רשימה מקבלת עמוד שער ושיר אחד בכל עמוד, עם הטרנספוז והקאפו שנבחרו.",
        ),
        steps(
          "ללחוץ „להדפיס” כדי לפתוח את חלון ההדפסה.",
          "ללחוץ „לייצא ל־PDF” ולבחור בחלון שמירה בתור PDF.",
          "ללחוץ „לייצא ל־Word” כדי לשמור קובץ `.docx`.",
        ),
        tip(
          "דיאגרמות אקורדים מודפסות כשהן מוצגות. הייצוא ל־Word לא כולל אותן.",
        ),
      ],
    },
  },
  {
    id: "shortcuts",
    title: { en: "Keyboard shortcuts", he: "קיצורי מקלדת" },
    keywords: {
      en: ["keys", "keyboard", "hotkey"],
      he: ["מקשים", "מקלדת"],
    },
    body: {
      en: [
        p("Press `?` outside a text field to see this list at any time."),
        key("focusSearch"),
        key("openSheet"),
        key("openSettings"),
        key("openHelp"),
        key("goSongs"),
        key("goSetlists"),
        key("close"),
      ],
      he: [
        p("לחיצה על `?` מחוץ לשדה טקסט מציגה את הרשימה בכל רגע."),
        key("focusSearch"),
        key("openSheet"),
        key("openSettings"),
        key("openHelp"),
        key("goSongs"),
        key("goSetlists"),
        key("close"),
      ],
    },
  },
];

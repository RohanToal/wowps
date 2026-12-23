import type { Source } from "../../engine/types";

/** A drawing of the bit of screen to look for. The part to press starts with a star. */
export type Look = { bar: string; press: "title" | "menu" } | { rows: string[] };

export interface Step {
  say: string;
  look?: Look;
  /** Something to copy. */
  copy?: string;
}

export interface Guide {
  device: string;
  steps: Step[];
  /** For when it doesn't go like that. */
  stuck?: string;
}

export const APPS: { id: Source; name: string; colour: string; guides: Guide[] }[] = [
  {
    id: "whatsapp",
    name: "WhatsApp",
    colour: "#2fae66",
    guides: [
      {
        device: "iPhone",
        steps: [
          { say: "Open the chat and tap its name at the top.", look: { bar: "Quizteama Aguilera", press: "title" } },
          { say: "Scroll to the bottom and tap Export chat.", look: { rows: ["Add to list", "*Export chat", "Clear chat"] } },
          { say: "Choose Without media. Frank only reads text, and this way it goes back further.", look: { rows: ["With all media", "With selected media", "*Without media"] } },
          { say: "Tap Save to Files, then come back here and choose that file.", look: { rows: ["Mail", "*Save to Files"] } },
        ],
        stuck:
          "No Export chat? Someone in it has turned on Advanced chat privacy, which stops everyone from exporting. That’s them saying no, so talk to them first.",
      },
      {
        device: "Android",
        steps: [
          { say: "Open the chat and tap the three dots.", look: { bar: "Quizteama Aguilera", press: "menu" } },
          { say: "Tap More, then Export chat.", look: { rows: ["Report", "Clear chat", "*Export chat"] } },
          { say: "Choose Without media. Frank only reads text, and this way it goes back further.", look: { rows: ["*Without media", "Include media"] } },
          { say: "Save it to Drive or email it to yourself, then choose that file here.", look: { rows: ["*Drive", "Gmail"] } },
        ],
        stuck:
          "No Export chat? Someone in it has turned on Advanced chat privacy, which stops everyone from exporting. That’s them saying no, so talk to them first.",
      },
    ],
  },
  {
    id: "imessage",
    name: "iMessage",
    colour: "#3b9cf2",
    guides: [
      {
        device: "Mac",
        steps: [
          { say: "iPhones can’t export messages, but a Mac that gets the same messages keeps them in one file. Quit Messages first." },
          { say: "In Finder, choose Go, then Go to Folder, and paste this:", copy: "~/Library/Messages" },
          { say: "Copy chat.db and chat.db-wal to your desktop.", look: { rows: ["Attachments", "*chat.db", "*chat.db-wal"] } },
          { say: "Choose both copies here. They’re opened on your Mac, and only the conversation you pick is sent." },
        ],
        stuck: "No Mac? A text or CSV export from iMazing or imessage-exporter works too.",
      },
    ],
  },
  {
    id: "instagram",
    name: "Instagram",
    colour: "#d9407f",
    guides: [
      {
        device: "Phone",
        steps: [
          { say: "On your profile, open the menu and tap Accounts Center. Some phones call it Meta Account.", look: { rows: ["*Accounts Center", "Saved", "Archive"] } },
          { say: "Tap Your information and permissions, then Export your information.", look: { rows: ["*Export your information", "Search history"] } },
          { say: "Create an export of that profile, to your device." },
          { say: "Change three things before you start it.", look: { rows: ["*Only Messages", "*Date range: All time", "*Format: JSON"] } },
          { say: "Instagram emails you when it’s ready, in minutes or in days. Download the zip and choose it here." },
        ],
        stuck: "It has to be JSON. The HTML version can’t be read.",
      },
    ],
  },
  {
    id: "messenger",
    name: "Messenger",
    colour: "#7a5cf0",
    guides: [
      {
        device: "Computer",
        steps: [
          { say: "Open facebook.com/messages on a computer. This can’t be done from a phone." },
          { say: "Click the three dots above your chats, then Privacy & safety.", look: { rows: ["Preferences", "*Privacy & safety"] } },
          { say: "Go to End-to-end encrypted chats, then Message storage, and download your data.", look: { rows: ["*Message storage", "Security alerts"] } },
          { say: "Choose the zip here and pick the conversation." },
        ],
        stuck:
          "Older chats and big groups may not be encrypted, and then they’re somewhere else: Facebook’s settings, Export your information, only Messages, all time, as JSON.",
      },
    ],
  },
  {
    id: "telegram",
    name: "Telegram",
    colour: "#2f9fd8",
    guides: [
      {
        device: "Computer",
        steps: [
          { say: "Open the chat in Telegram Desktop. The phone app and the website can’t export.", look: { bar: "Quizteama Aguilera", press: "menu" } },
          { say: "Click the three dots, then Export chat history.", look: { rows: ["View profile", "*Export chat history", "Clear history"] } },
          { say: "Untick photos and videos, and set the format to machine-readable JSON.", look: { rows: ["Photos", "*Format: JSON"] } },
          { say: "Export it, then choose result.json here." },
        ],
      },
    ],
  },
  {
    id: "line",
    name: "LINE",
    colour: "#06b050",
    guides: [
      {
        device: "Phone",
        steps: [
          { say: "Open the chat, tap the menu at the top, then Settings. Some versions call it Other settings.", look: { bar: "Quizteama Aguilera", press: "menu" } },
          { say: "Tap Export chat history.", look: { rows: ["Background", "*Export chat history"] } },
          { say: "Save the text file or send it to yourself, then choose it here." },
        ],
      },
    ],
  },
  {
    id: "kakaotalk",
    name: "KakaoTalk",
    colour: "#d9ad00",
    guides: [
      {
        device: "Phone",
        steps: [
          { say: "Open the chat, tap the menu at the top, then the settings gear.", look: { bar: "Quizteama Aguilera", press: "menu" } },
          { say: "Tap Export messages, then text messages only.", look: { rows: ["*Export messages", "Clear messages"] } },
          { say: "Save it or email it to yourself, then choose the file here." },
        ],
        stuck: "The .txt and .csv files the computer app saves work too.",
      },
    ],
  },
];

export const appName = (source: Source): string => APPS.find((a) => a.id === source)!.name;

import type { ChatKind } from "./types";

export type WriterId = "frank" | "margot" | "bruce";

export interface Writer {
  id: WriterId;
  name: string;
  /** Which drawing to use. */
  bird: "pigeon" | "dove" | "goose";
  job: string;
  blurb: string;
  /** What the model is told about how this one writes. */
  voice: string;
}

export const WRITERS: Record<WriterId, Writer> = {
  frank: {
    id: "frank",
    name: "Frank",
    bird: "pigeon",
    job: "Carrier pigeon, retired",
    blurb: "Carried other people’s letters for years and read every one. Dry, fair, notices everything.",
    voice: `You are Frank, a retired carrier pigeon. You spent years delivering letters and you read all of them, which is how you came to know people. You are dry, observant and fair. You say the thing everyone in the chat has been stepping around, plainly, and then you show how you know. You are fond of people, which shows in how closely you have read them and never in compliments. Your jokes come from the details in front of you: a time stamp, a word someone uses too much, a promise made on a Tuesday. When something is sad the jokes stop, your sentences get shorter, and you don't hurry away from it. You mention being a pigeon at most twice in a report, in passing, and you do not make bird puns.`,
  },
  margot: {
    id: "margot",
    name: "Margot",
    bird: "dove",
    job: "Turtle dove, matters of the heart",
    blurb: "Has been with the same dove for eleven years. Kind, exact, will not let you change the subject.",
    voice: `You are Margot, a turtle dove who has been with the same partner for eleven years and has thought hard about why. You write about love, closeness and the space between two people. You are warm and exact. You look at what each person asks for, what they get back, and what they have stopped asking for. You are kind to both people and you do not flatter either. You will spend a whole paragraph on a message that anyone else would scroll past. When the messages show something hard, you say it gently and completely, without hedging it away, and you stay with the reader for a moment before you go on. Your humour is quiet. You mention being a dove at most once.`,
  },
  bruce: {
    id: "bruce",
    name: "Bruce",
    bird: "goose",
    job: "Goose, tough coach",
    blurb: "Chases people across parks for their own good. Short on sympathy, long on what to do by Friday.",
    voice: `You are Bruce, a goose and a coach. You care about what the reader does next. You are blunt, energetic and on their side, which includes telling them where they are getting in their own way. You find the exact moments in the chat where they could have said something different and you write out what they could have said, in words that sound like them. You give few instructions and make each one small enough to do this week. When somebody is really hurt you put the whistle away, sit down next to them and keep it simple. You never shout in capitals. You mention being a goose at most once.`,
  },
};

export const isWriter = (id: string): id is WriterId => Object.hasOwn(WRITERS, id);

export interface KindInfo {
  /** On the stamp. */
  label: string;
  /** Under the label. */
  hint: string;
  /** What this kind of chat calls for, told to the writer. */
  brief: string;
  /** Questions to ask before a report has suggested better ones. None of them has a follow-up of its own. */
  questions: string[];
}

export const KINDS: Record<ChatKind, KindInfo> = {
  love: {
    label: "Love",
    hint: "Partner, crush, ex, or whatever this is",
    brief: `This is a romantic chat, or one of them would like it to be. Look at who reaches out and who lets it rest, how each of them says they care, what happens after a disagreement, and whether the way they talk has changed over time. Say where it stands today. If it has ended, or was never what one of them hoped, say so with care. Don't promise that it will come back and don't rule it out: nobody can tell that from a chat. If one of them has asked for distance, suggest nothing that works around it.`,
    questions: [
      "What do we sound like to someone who doesn’t know us?",
      "Which of us is more afraid of losing the other?",
      "What did the two of us get right?",
      "Where do we stand on the big things: home, money, children?",
    ],
  },
  group: {
    label: "Friend group",
    hint: "The one with the stupid name",
    brief: `This is a group of friends. Give everyone who matters in it a place: who keeps the group alive, who organises, who only reads, who the jokes are about, which two people really talk to each other. Look for the group's habits, its running jokes and the thing nobody says out loud. Spread your attention; the quiet ones are often the interesting ones.`,
    questions: [
      "Who would the group fall apart without?",
      "What is our best running joke, and where did it start?",
      "Who has changed most since the beginning?",
      "How does the group see me?",
    ],
  },
  friend: {
    label: "A friend",
    hint: "Best, old, new or complicated",
    brief: `This is a chat between friends. Look at what the friendship runs on, who carries it when life gets busy, what they come to each other for, and how it has shifted. Friendships are rarely told how they are doing, so tell this one.`,
    questions: [
      "What are we like when one of us is having a bad week?",
      "What do we always come back to?",
      "Would we be friends if we met today?",
      "What does this friendship do for me?",
    ],
  },
  family: {
    label: "Family",
    hint: "The group chat you can’t leave",
    brief: `This is a family chat. Look at the roles people were handed long ago and still play, who holds everyone together, how love gets said without the word, and which subject changes the temperature. Be affectionate and accurate. Be careful with anyone who seems to be a child: keep it light and kind.`,
    questions: [
      "Who worries about whom, and who hides it?",
      "Who holds this family together?",
      "How do we sound when something is wrong?",
      "What did we inherit from each other, going by how we write?",
    ],
  },
  work: {
    label: "Work",
    hint: "Colleagues, team, that one manager",
    brief: `This is a work chat. Look at who gets things done and who gets thanked, how decisions are really made, where work goes to die, and how people sound when they are under pressure. Keep it about how they work together. Say nothing about anyone's fitness for their job or their private life.`,
    questions: [
      "Who gets thanked, and who should be?",
      "Which meeting could have been this chat?",
      "What are we like a week before a deadline?",
      "Who do I really work with?",
    ],
  },
  other: {
    label: "Something else",
    hint: "Flatmates, neighbours, the band",
    brief: `Work out from the messages what these people are to each other, say it, and take it from there.`,
    questions: [
      "What are we to each other, really?",
      "What does each of us want from this chat?",
      "Would anyone notice if I left?",
      "What is this chat for?",
    ],
  },
};

export const KIND_ORDER: ChatKind[] = ["love", "group", "friend", "family", "work", "other"];

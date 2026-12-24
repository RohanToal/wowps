import type { Species } from "./birds";
import type { ChatKind, Person } from "./types";
import type { WriterId } from "./writers";

/**
 * Every report that can follow the first one. All of them can be ordered for any chat, from any
 * writer, at any time. Each has questions of its own, asked before it is written.
 */
export type FollowUpId =
  | "question"
  | "second"
  | "change"
  | "even"
  | "argument"
  | "unsaid"
  | "love"
  | "close"
  | "like"
  | "stay"
  | "mine"
  | "person"
  | "roles"
  | "decide"
  | "say"
  | "case"
  | "awards"
  | "best"
  | "since"
  | "across";

/** What decides how a follow-up is worded for a chat. */
export interface Scene {
  kind: ChatKind;
  /** The other person, when there are only two. */
  other: string | null;
  /** Someone has already finished a report about it. */
  reported: boolean;
}

/** Something worth knowing before a report is written. */
export interface Ask {
  id: string;
  question: string;
  /** Offers the people in the chat as answers. */
  people?: "everyone" | "others";
  /** Offers the chats that are being read. */
  chats?: boolean;
  /** Answers to tap, after any people or chats. */
  choices?: string[];
  /** How many can be picked. One, unless this says more. */
  most?: number;
  /** There is room for words of their own, and this is what might go there. */
  words?: string;
  /** The report can't be written without an answer. Everything else can be skipped. */
  needed?: boolean;
  /** Still true for the reports after this one, so later writers are told as well. */
  lasting?: boolean;
  /** Said straight away when one of these answers is picked. */
  note?: { picks: string[]; text: string };
}

export interface Answer {
  ask: string;
  question: string;
  picks: string[];
  words: string;
  lasting?: boolean;
}

/** What a writer's instructions depend on. */
export interface Briefing extends Scene {
  reader: string;
  picked: (ask: string) => string[];
  /** How many messages came in after the last report, and the number of the first. Null without an earlier report. */
  news: { count: number; from: number } | null;
}

export interface FollowUp {
  bird: Species;
  name: (s: Scene) => string;
  what: (s: Scene) => string;
  /** Who it suits best. The reader can pick any of the three. */
  writer: WriterId;
  asks: (s: Scene) => Ask[];
  /** The question that takes an idea from somewhere else, like the ones a report ends with. */
  takes?: string;
  brief: (b: Briefing) => string;
  /** How much there is to say, if that's more or less than usual. */
  size?: "full" | "brief";
}

const some = (...asks: (Ask | false)[]): Ask[] => asks.filter((a) => a !== false);
const always = (text: string) => () => text;

/** Answers that say someone may not be safe. They change how the report is written. */
export const UNSAFE = ["Not always", "No"];
export const SAFE_NOTE =
  "That matters more than any report. If you’re in danger now, call your local emergency number. A domestic abuse line will talk with you for free, whatever you decide. findahelpline.com lists them by country.";
/** The one address in any report that can be pressed. */
export const HELPLINES = "findahelpline.com";
/** Whether the reader said that they don't always feel safe. Everything gets plainer from there. */
export const feelsUnsafe = (answers: Pick<Answer, "ask" | "picks">[] = []): boolean =>
  answers.some((a) => a.ask === "safe" && a.picks.some((p) => UNSAFE.includes(p)));

/** The mysteries an investigation can be about. */
export const CASES = {
  charge: "Who’s really in charge",
  plans: "Why plans never happen",
  silent: "Who reads it all and says nothing",
  chat: "What happened to this chat",
  any: "Surprise me",
};

const CARE = ["Hearing it", "Being remembered", "Help I didn’t ask for", "Time together", "Being teased", "Being left in peace"];

/** What the reader is weighing up in "Stay or go". */
const BOND: Record<ChatKind, string> = {
  love: "this relationship",
  group: "this group",
  friend: "this friendship",
  family: "how close to stay to this family",
  work: "this job or team",
  other: "this",
};

export const FOLLOW_UPS: Record<FollowUpId, FollowUp> = {
  question: {
    bird: "owl",
    name: always("Your own question"),
    what: always("Ask anything. The answer comes first and the evidence after."),
    writer: "frank",
    takes: "question",
    asks: () => [
      { id: "question", question: "What do you want to know?", words: "Why do they go quiet whenever I mention the summer?", needed: true },
      { id: "why", question: "What made you think of it?", words: "Something that happened, or a message that stuck" },
      { id: "guess", question: "What do you think the answer is?", words: "Your guess, so the report can disagree with it" },
    ],
    brief: ({ reader }) =>
      `Answer that question plainly before the first heading, then show how you got there. If the messages can't answer it, say that and answer the nearest question they can. If ${reader} made a guess, say how close it is.`,
  },

  second: {
    bird: "woodpecker",
    name: ({ reported }) => (reported ? "A second opinion" : "The full report"),
    what: ({ reported }) =>
      reported ? "The whole chat again, by someone else, with whatever the last report missed." : "Everyone in the chat, and what’s going on between them.",
    writer: "margot",
    asks: ({ reported }) =>
      some(
        reported && { id: "verdict", question: "What did you make of the last report?", choices: ["Spot on", "Mostly right", "Too kind", "Too harsh", "It missed the point"] },
        reported && { id: "unheard", question: "Who didn’t get a fair hearing?", people: "everyone", most: 2 },
        {
          id: "where",
          question: "Where is it worth looking hardest?",
          choices: ["The early days", "The last few weeks", "Late at night", "The jokes", "The arguments", "Whatever got no answer"],
          most: 3,
        },
      ),
    brief: ({ reader, reported }) =>
      reported
        ? `${reader} wants a second opinion: a full report on this chat, from you, as if you had it to yourself. Read it fresh and make up your own mind. Where you agree with an earlier report, say so in a line and move on. Where you don't, say what it missed or misread and show the messages. Use messages it didn't quote.`
        : `${reader} wants the full report: everyone in this chat, and what is going on between them.`,
    size: "full",
  },

  change: {
    bird: "cuckoo",
    name: always("How it changed"),
    what: always("The beginning, the middle and now, side by side, and when it turned."),
    writer: "margot",
    asks: () => [
      { id: "turn", question: "Was there a before and an after?", words: "A move, a baby, a falling-out. Roughly when, if you remember", lasting: true },
      { id: "way", question: "Which way has it gone?", choices: ["Closer", "Further apart", "Up and down", "Much the same", "I can’t tell"] },
      { id: "miss", question: "What do you miss?", words: "Something one of you used to say or do" },
    ],
    brief: () =>
      `Compare how they were at the beginning, in the middle and lately. Put an early message next to a late one about the same kind of thing, so that the difference can be seen: how they say hello, how they make plans, how they make up. Find the week it turned, if there is one, and say what was going on around it. Say what got better as well as what got lost. If it changed slowly, say that instead of inventing a turning point.`,
  },

  even: {
    bird: "seagull",
    name: always("Is it even?"),
    what: always("Who writes first, who waits and who remembers, added up."),
    writer: "frank",
    asks: () => [
      { id: "more", question: "Who do you think puts in more?", people: "everyone", choices: ["About the same"] },
      {
        id: "notice",
        question: "Where do you notice it?",
        choices: ["Writing first", "Answering", "Making plans", "Listening", "Remembering things", "Saying sorry", "Favours and money"],
        most: 3,
      },
      { id: "bother", question: "Does it bother you?", choices: ["Yes", "Sometimes", "No, I’m curious"] },
    ],
    brief: () =>
      `Settle it. Who starts, who answers and how fast, who asks the questions, who remembers, who makes plans happen, who says sorry, who carries someone through a bad week. Use the counts where there are counts and messages where there aren't, and keep the two apart. Some of what looks uneven is two people caring in different ways, so say which differences matter. Give your answer in one sentence that everyone involved would have to accept.`,
  },

  argument: {
    bird: "rooster",
    name: always("The argument under the argument"),
    what: always("What you keep falling out over, and what it’s really about."),
    writer: "frank",
    asks: () => [
      {
        id: "over",
        question: "What do you fall out over?",
        choices: ["Plans", "Time", "Money", "Slow answers", "Other people", "Things at home", "How something was said", "We don’t"],
        most: 3,
        words: "Or the last one you had",
      },
      { id: "sorry", question: "Who says sorry first?", people: "everyone", choices: ["Nobody"] },
      { id: "ends", question: "How does it usually end?", choices: ["Someone says sorry", "With a joke", "In silence", "It wears off", "It doesn’t"] },
    ],
    brief: () =>
      `Find the disagreements, including the polite ones: the short answer, the "fine", the silence that lasted longer than usual. Put two or three of them side by side and show what they have in common. Say what each person is defending when they argue, in words that person would accept. Then show how they make up, who moves first and what it costs. If they hardly ever argue, say so and look at how they avoid it.`,
  },

  unsaid: {
    bird: "ostrich",
    name: always("What never got said"),
    what: always("The questions nobody answered, and the subject that always gets changed."),
    writer: "margot",
    asks: ({ other }) => [
      {
        id: "avoid",
        question: other ? "What do you both avoid?" : "What do you all avoid?",
        choices: ["Money", "The future", "Feelings", "One old argument", "Someone who isn’t here", "Nothing I know of"],
        most: 3,
        words: "Or something else",
      },
      { id: "say", question: "What have you been wanting to say?", words: "It doesn’t have to come out well" },
      { id: "hear", question: "What are you waiting to hear?", words: "And from whom" },
    ],
    brief: () =>
      `Look for what is missing: questions that never got an answer, subjects that come up once and never again, moments where someone began to say something and took it back, deleted it or made a joke of it, the thing one of them keeps hinting at. Show each gap: the question, and what came instead. The counts list questions that were left hanging; most are trivial, so choose the ones that aren't. Then say what you think would be said if somebody said it, and mark it as your guess.`,
  },

  love: {
    bird: "swan",
    name: always("How you say you care"),
    what: ({ other }) => (other ? "How each of you shows it, and whether the other one notices." : "How each of you shows it, and who notices."),
    writer: "margot",
    asks: ({ kind }) =>
      some(
        { id: "feel", question: "What makes you feel cared for?", choices: CARE, most: 2, words: "Or something only they do" },
        { id: "more", question: "What do you wish there was more of?", choices: CARE, most: 2 },
        kind === "love" && { id: "are", question: "What are you to each other?", choices: ["Together", "It’s new", "It’s complicated", "Not any more", "Something else"], lasting: true },
      ),
    brief: ({ reader }) =>
      `How does each person here show that they care? Look past the words to the lifts, the food, the reminders, the teasing, the "text me when you're home". Show each one's way of doing it with a message or two. Then show a moment where it landed and one where it went past the other person unnoticed. End with the one thing each of them could do that the other would recognise straight away. Compare what ${reader} says they want with what they are already being given.`,
  },

  close: {
    bird: "penguin",
    name: ({ other }) => (other ? "How close are you?" : "Who is close to whom"),
    what: ({ other }) =>
      other ? "What you tell each other, what you only joke about, and what you keep back." : "The pairs inside the group, and who is standing at the edge of it.",
    writer: "margot",
    asks: ({ other }) =>
      other
        ? [
            { id: "near", question: "How close would you say you are?", choices: ["Very", "Close enough", "We used to be", "Less than I’d like", "No idea"] },
            { id: "only", question: `What do you only talk about with ${other}?`, words: "A kind of joke, a kind of worry" },
            { id: "keep", question: "What do you keep back?", words: "And why, if you know" },
          ]
        : [
            { id: "bet", question: "Which two would you bet on?", people: "everyone", most: 2 },
            { id: "place", question: "Where do you think you are in it?", choices: ["In the middle", "Close to one of them", "At the edge", "No idea"] },
            { id: "tied", question: "Is anyone related, together or living together?", words: "Marcie and Tobes share a flat", lasting: true },
          ],
    brief: ({ reader, other }) =>
      other
        ? `How close are these two? Look at what they tell each other, what they only say as a joke, who hears bad news first, whether they can be boring together, and what they keep at arm's length. Look at what each of them starts to say and doesn't finish. Say how close they are in one plain sentence, and whether both of them would say the same.`
        : `Draw the map of this group in words. Who really talks to whom, whose jokes get picked up, who gets asked how they are, who writes into silence. The counts say who writes straight after whom: use them, and remember that talking a lot is not the same as being close. Name the closest pair and prove it. Say who holds two halves together, and who is at the edge of it, kindly. Say where ${reader} stands, and whether they bet on the right two.`,
  },

  like: {
    bird: "robin",
    name: always("Do they like me?"),
    what: always("The signs for and against, and an honest conclusion."),
    writer: "margot",
    asks: ({ other }) =>
      some(
        !other && { id: "who", question: "Who do you mean?", people: "others", choices: ["All of them"] },
        {
          id: "met",
          question: "How do you know each other?",
          choices: ["We met online", "Through friends", "School or work", "We go back years", "We haven’t met yet"],
          lasting: true,
        },
        { id: "hope", question: "What are you hoping for?", choices: ["A yes", "A no", "I just want to know"] },
        { id: "wonder", question: "What makes you wonder?", words: "Something they did, or didn’t do" },
      ),
    brief: ({ reader, kind, other, picked }) => {
      const who = other ?? picked("who").find((p) => p !== "All of them") ?? "the others";
      return `${reader} wants to know whether ${who} like${who === "the others" ? "" : "s"} them${kind === "love" ? ", and in this chat that probably means more than as a friend" : ""}. Weigh it: who writes first, how fast and how fully they answer, what they remember, what they ask, whether they make plans and keep them, what they do when ${reader} goes quiet. Give the signs against as much room as the signs for. Then say what you think and how sure you are. Don't dress up a no: say it the way a good friend would. If someone has said no or asked for space, that is the answer, so say it and leave it there. Never suggest a trick, a test, or making anyone jealous.`;
    },
  },

  stay: {
    bird: "heron",
    name: always("Stay or go"),
    what: always("What staying would take and what leaving would cost. The decision stays yours."),
    writer: "margot",
    asks: () => [
      { id: "where", question: "Where are you with it?", choices: ["I’m staying, and it’s hard", "I can’t decide", "I’m halfway out", "It’s over and I want to understand it"] },
      { id: "change", question: "What would have to change?", words: "The one thing, if you had to pick" },
      {
        id: "keeps",
        question: "What keeps you there?",
        choices: ["The people", "Our history", "Children", "Money or work", "Habit", "Hope", "Not wanting to hurt anyone"],
        most: 3,
        words: "Or something else",
      },
      { id: "safe", question: "Do you feel safe with them?", choices: ["Yes", "Not always", "No", "I’d rather not say"], lasting: true, note: { picks: UNSAFE, text: SAFE_NOTE } },
    ],
    brief: ({ reader, kind, picked }) =>
      picked("safe").some((p) => UNSAFE.includes(p))
        ? `${reader} is weighing whether to leave, and has told you they don't always feel safe. That makes this serious: follow the rules for when it is serious. Say what you see in the messages that would make a person feel unsafe, plainly, with their dates. Don't weigh staying against leaving, don't suggest a talk to clear the air or counselling together, and don't advise confronting anyone or announcing that they are leaving: leaving can be the most dangerous moment, and it goes better with a plan made with someone who knows how. Point to a domestic abuse line, for a talk that commits them to nothing: ${HELPLINES} lists them by country, and give no number or address that you aren't certain of. Use no charts, cards or birds.`
        : `${reader} is weighing up ${BOND[kind]}: stay or go. You don't get a vote and you don't give one. Set out what the messages show about how it is now, what has been tried, what changed afterwards, and what keeps coming back. Say what staying would ask of ${reader}, and what leaving would. Say which of their reasons the messages support and which they don't. Be fair to everyone who isn't here to answer. End with the question that you think decides it. If the messages show anyone being controlled, threatened or hurt, stop weighing and follow the rules for when it is serious.`,
  },

  mine: {
    bird: "peacock",
    name: always("Your half of it"),
    what: always("Only about you: how you come across, and what you do when it gets difficult."),
    writer: "bruce",
    asks: () => [
      { id: "seem", question: "How do you think you come across?", choices: ["Warm", "Funny", "Distant", "Bossy", "Easy-going", "Needy", "Reliable", "Hard to reach"], most: 3 },
      {
        id: "hard",
        question: "What do you do when it gets difficult?",
        choices: ["Make a joke", "Go quiet", "Explain too much", "Say sorry", "Get angry", "Change the subject"],
        most: 2,
      },
      {
        id: "better",
        question: "What would you like to get better at?",
        choices: ["Answering", "Asking", "Saying no", "Saying sorry", "Saying what I mean", "Letting things go"],
        most: 2,
        words: "Or something else",
      },
    ],
    brief: ({ reader }) =>
      `Write only about ${reader}. How they come across, going by what they write and by how people answer it. What they do when something gets difficult. What they ask for outright, what they only hint at, and what they give without being asked. Name one thing they do well without knowing it and one that costs them, with two or three messages for each. Say where they see themselves clearly and where they don't. Other people appear only as far as they show ${reader}. Use one card, for ${reader}.`,
  },

  person: {
    bird: "flamingo",
    name: ({ other }) => (other ? `A portrait of ${other}` : "A portrait of one of them"),
    what: always("How they talk, what they care about, and what they come to you for."),
    writer: "frank",
    asks: ({ other }) =>
      some(
        !other && { id: "who", question: "Who?", people: "others", needed: true },
        { id: "them", question: other ? `What is ${other} to you?` : "What are they to you?", words: "The sister-in-law who organises Christmas", lasting: true },
        {
          id: "about",
          question: "What do you want to understand?",
          choices: ["Why they go quiet", "What they want from me", "Whether they’re all right", "How to get through to them", "What they really think"],
          most: 2,
          words: "Or something else",
        },
      ),
    brief: ({ reader, other, picked }) => {
      const who = other ?? picked("who")[0];
      return `Write a portrait of ${who}. How they talk, what they care about, what they do when they are tired, hurt or pleased, what they come to ${reader} for${other ? "" : ", and how they are with the others"}. Stay with what the messages show. Where you are guessing at what somebody feels, say that it's a guess. This is a portrait and not a case against anyone: ${who} should be able to read it and nod. Use one card, for ${who}.`;
    },
  },

  roles: {
    bird: "hen",
    name: always("Who plays which part"),
    what: ({ other }) =>
      other ? "The one who plans, the one who forgets, and who handed out the parts." : "The organiser, the peacemaker, the one who read it and said nothing.",
    writer: "frank",
    asks: () => [
      { id: "who", question: "Who’s who?", words: "Rosa is my aunt, Dev is the eldest, Ines married in", lasting: true },
      {
        id: "part",
        question: "Which part did you get?",
        choices: ["The organiser", "The peacemaker", "The funny one", "The responsible one", "The baby", "The difficult one", "The one who goes quiet"],
        most: 2,
      },
      { id: "asked", question: "Did you ask for it?", choices: ["Yes", "No", "It just happened"] },
    ],
    brief: ({ reader }) =>
      `Give everyone their part: the one they were handed or the one they took. Show each part in action with a message. Look for who handed it over, for the part nobody wanted, the one two people fight over, and what happens when somebody steps out of theirs. Say what ${reader}'s part is and what it would look like to put it down for a week. Use a card for each person who matters.`,
  },

  decide: {
    bird: "duck",
    name: always("How things get decided"),
    what: always("Who settles it, who hears last, and why Saturday never happens."),
    writer: "bruce",
    asks: () => [
      { id: "stuck", question: "What should have happened by now?", words: "The weekend away, the new boiler, the second album" },
      { id: "who", question: "Who is supposed to decide?", people: "everyone", choices: ["Nobody knows"] },
      { id: "you", question: "What do you usually do?", choices: ["Suggest things", "Wait and see", "Say “sounds good”", "Do it myself"] },
    ],
    brief: () =>
      `Work out how decisions really get made here. Follow two or three plans from the first mention to whatever became of them. Who proposes, who goes quiet, who says "sounds good" and disappears, who does it in the end. Say who decides, whatever they would call it themselves. Say where things get stuck, and name one change, small enough to try on the very next plan.`,
  },

  say: {
    bird: "parrot",
    name: always("What to say next"),
    what: always("A message you could send today, word for word, and what to leave out of it."),
    writer: "bruce",
    asks: ({ other }) =>
      some(
        {
          id: "aim",
          question: "What are you trying to do?",
          choices: ["Clear something up", "Say sorry", "Ask for something", "Say no", "Get closer", "Get some distance", "Start talking again", "End it"],
          most: 2,
          words: "Or put it your way",
        },
        !other && { id: "to", question: "Who is it for?", people: "others", choices: ["Everyone"] },
        { id: "tried", question: "What have you tried already?", words: "What you said, and what came back" },
        { id: "sound", question: "How do you want to sound?", choices: ["Warm", "Direct", "Light", "Careful", "Final"], most: 2 },
      ),
    brief: ({ reader, other, picked }) => {
      const to = other ?? picked("to").find((p) => p !== "Everyone");
      return `${reader} wants to know what to say${to ? ` to ${to}` : ""}. Give them the words. Say in a few lines what the last messages left hanging. Then write the message with the draft mark, the way ${reader} really writes in this chat: their length, their punctuation, their language. Say why it should work with ${to ?? "these people"}, and point at moments where something like it did or didn't. Offer one other version, shorter or braver. Then say what to leave out, with an example from the chat of how that went before. End with what to do if nothing comes back. Nothing underhand: no tests, no guilt, no games with waiting. Use no cards.`;
    },
    size: "brief",
  },

  case: {
    bird: "crow",
    name: always("An investigation"),
    what: always("One mystery, the suspects, the evidence and a verdict."),
    writer: "frank",
    asks: ({ other }) => [
      {
        id: "case",
        question: "What’s the case?",
        choices: [CASES.charge, CASES.plans, ...(other ? [] : [CASES.silent]), CASES.chat, CASES.any],
        words: "Or a mystery of your own",
      },
      { id: "suspect", question: "Who’s your main suspect?", people: "everyone" },
      { id: "know", question: "What do you know that isn’t in the chat?", words: "Motives, alibis, who was in Leeds that weekend" },
    ],
    brief: ({ reader }) =>
      `Write it up as an investigation. The case is in ${reader}'s answers; if they left it to you, pick the best mystery this chat has. Set out the facts with their times. Question each suspect through their own messages. Follow one false lead and drop it. Then give the evidence that settles it, and a verdict that says how sure you are. If ${reader} named a suspect, clear or convict them. Keep it light, because it's a chat and not a crime. If what you find is sad instead of funny, say so and stop playing detective.`,
  },

  awards: {
    bird: "magpie",
    name: always("The awards"),
    what: ({ other }) => (other ? "A few each, on the evidence, and one you’ll have to share." : "One each, on the evidence."),
    writer: "frank",
    asks: ({ other }) =>
      some(
        {
          id: "which",
          question: "Which ones have to be in it?",
          choices: ["Slowest answer", "Best excuse", "Kindest thing said", "Funniest line", "Most dramatic", "Biggest flake"],
          most: 4,
          words: "Or make one up",
        },
        { id: "tone", question: "How honest may it be?", choices: ["Gentle", "Honest", "Merciless"] },
        !other && { id: "spare", question: "Anyone to go easy on?", people: "others", most: 3 },
      ),
    brief: ({ other }) =>
      `Hold an awards ceremony. ${other ? "A few awards for each of them, and one they have to share" : "One award for everyone who matters, the quiet ones included"}, each with a name made for that person, the evidence quoted, and a runner-up where it was close. Give the ones that were asked for if the messages can support them. Nobody gets an award for how they look, for being ill, or for something that hurt them. Use a card for each winner next to the evidence, spread through the report instead of gathered at the end.`,
  },

  best: {
    bird: "pelican",
    name: always("The best of it"),
    what: always("The funniest, kindest and strangest parts, put together to keep."),
    writer: "margot",
    asks: () => [
      { id: "for", question: "What’s it for?", choices: ["Just me", "A birthday", "An anniversary", "A goodbye", "To make them laugh"] },
      { id: "must", question: "What has to be in it?", words: "The night with the kayak" },
      { id: "out", question: "What should stay out of it?", words: "Anything about the wedding" },
    ],
    brief: () =>
      `Put together the best of this chat, to keep: the funniest exchange, the kindest thing anyone did, the strangest week, the line somebody should have framed. Quote generously, eight to twelve times, and say in a sentence or two why each one is worth keeping. This one is fond from start to finish. Leave out arguments, secrets, and anything someone here wouldn't want read aloud at a party. If it's for an occasion, let the last word be a toast.`,
  },

  since: {
    bird: "swallow",
    name: always("Since last time"),
    what: ({ reported }) => (reported ? "What’s new since the last report, and whether anything changed." : "The last few weeks, set against everything before."),
    writer: "bruce",
    asks: ({ reported }) =>
      some(
        reported && { id: "did", question: "What did you do with the last report?", choices: ["Thought about it", "Showed it to them", "Changed something", "Nothing yet"], most: 2 },
        { id: "different", question: "What have you done differently?", words: "Even something small" },
        { id: "happened", question: "What has happened since?", words: "In the chat or away from it" },
      ),
    brief: ({ news }) =>
      news?.count
        ? `This chat has been reported on before, and ${news.count} message${news.count === 1 ? " has" : "s have"} come in since, from #${news.from} on. Compare the two: what changed, what carried on exactly as before, whether anything the last report pointed at has been done, and whether something new has started. Quote mostly the new messages. If it's too early to tell, say so plainly.`
        : `${news ? "Nothing has been added to this chat since the last report" : "There is no earlier report to compare with"}, so set the last few weeks of messages against everything before them: what changed, what carried on exactly as before, and whether something new has started. Say in a line that this is what you did.`,
  },

  across: {
    bird: "stork",
    name: always("You, across your chats"),
    what: always("Two to five of your chats read together, to see who you are in each."),
    writer: "frank",
    takes: "look",
    asks: () => [
      { id: "same", question: "Are you the same person in all of them?", choices: ["Yes", "Nearly", "Not at all", "I’ve never thought about it"] },
      { id: "self", question: "Where are you most yourself?", chats: true },
      {
        id: "look",
        question: "What is it worth looking for?",
        choices: ["What I repeat", "Where I’m kindest", "Who I make time for", "Where I go quiet", "What I hide"],
        most: 3,
        words: "Or something else",
      },
    ],
    brief: ({ reader }) =>
      `This report is about ${reader}, who is the only person in all of these chats. Compare how they write in each: who they are funny with, where they ask for help, where they say sorry, who gets a quick answer and who waits. Look for the thing they do in every chat without noticing, and the thing they do in only one. Quote from every chat. Say what each one gets from ${reader} that the others don't, and what they might take from one into another. Judge ${reader} and nobody else: the other people are only there to show who ${reader} is with them.`,
    size: "full",
  },
};

export const FOLLOW_UP_IDS = Object.keys(FOLLOW_UPS) as FollowUpId[];
export const isFollowUp = (id: unknown): id is FollowUpId => typeof id === "string" && Object.hasOwn(FOLLOW_UPS, id);

/** How long reports are, for chats with fewer than so many messages. The more there is to read, the more there is to say. */
const LENGTHS: { under: number; full: string; usual: string; brief: string }[] = [
  { under: 200, full: "700 to 1,100 words in three or four sections", usual: "700 to 1,100 words in three or four sections", brief: "600 to 900 words in three or four sections" },
  { under: 1000, full: "1,300 to 1,900 words in four or five sections", usual: "1,000 to 1,500 words in three to five sections", brief: "600 to 1,000 words in three or four sections" },
  { under: Infinity, full: "2,000 to 2,600 words in four to six sections", usual: "1,500 to 2,200 words in four or five sections", brief: "700 to 1,100 words in three or four sections" },
];

/** How long a report about so many messages should be. Without a name it's a first report. */
export const lengthOf = (about: FollowUpId | undefined, messages: number): string =>
  LENGTHS.find(({ under }) => messages < under)![about ? (FOLLOW_UPS[about].size ?? "usual") : "full"];

/** How many chats can be read together. */
export const FEWEST_CHATS = 2;
export const MOST_CHATS = 5;

/** The ones that suit each kind of chat best. They are listed first, and all the others right after. */
const SUITED: Record<ChatKind, FollowUpId[]> = {
  love: ["love", "argument", "change", "even", "say"],
  group: ["awards", "close", "case", "decide", "roles"],
  friend: ["even", "close", "change", "unsaid", "best"],
  family: ["roles", "love", "unsaid", "argument", "best"],
  work: ["decide", "mine", "roles", "say", "even"],
  other: ["case", "roles", "close", "mine", "awards"],
};

export function catalogue(kind: ChatKind): { first: FollowUpId[]; rest: FollowUpId[] } {
  const first: FollowUpId[] = ["question", ...SUITED[kind]];
  return { first, rest: FOLLOW_UP_IDS.filter((id) => !first.includes(id)) };
}

/** Asked before every follow-up, whichever it is. */
export function alwaysAsked(about: FollowUpId, { other, reported }: Scene): Ask[] {
  return some(
    {
      id: "off",
      question: about === "across" ? "What don’t the chats show?" : "What doesn’t the chat show?",
      choices:
        about === "across"
          ? undefined
          : other
            ? ["We live together", "We see each other a lot", "We talk on the phone", "We live far apart", "We’ve never met"]
            : ["We see each other a lot", "There are other chats", "Some of us are related", "We’ve never all met"],
      most: 3,
      words: "Calls, real life, what came before the first message",
      lasting: true,
    },
    reported && { id: "wrong", question: "What did the last report get wrong?", words: "That wasn’t silence, I was on a plane", lasting: true },
  );
}

/** Everything a report asks first, in order. */
export const allAsks = (about: FollowUpId, scene: Scene): Ask[] => [...FOLLOW_UPS[about].asks(scene), ...alwaysAsked(about, scene)];

export function sceneOf(chat: { kind: ChatKind; people: Pick<Person, "id" | "name">[]; me: number }, reported: boolean): Scene {
  const others = chat.people.filter((p) => p.id !== chat.me);
  return { kind: chat.kind, other: others.length === 1 ? others[0].name : null, reported };
}

/** What was asked for, in words: the question itself, or else the name of the report. */
export function askedFor({ about, answers = [] }: { about?: FollowUpId; answers?: Answer[] }, scene: Scene): string {
  if (!about) return "";
  const said = (ask: string) => answers.find((a) => a.ask === ask);
  if (about === "question") return said("question")?.words ?? "";
  return FOLLOW_UPS[about].name(about === "person" ? { ...scene, other: scene.other ?? said("who")?.picks[0] ?? null } : scene);
}

/** A second opinion should come from someone else, if there is anyone left. */
export function suggestedWriter(about: FollowUpId, used: WriterId[]): WriterId {
  const usual = FOLLOW_UPS[about].writer;
  if (about !== "second") return usual;
  return (["margot", "bruce", "frank"] as const).find((w) => !used.includes(w)) ?? usual;
}

export interface Pickable {
  people: Pick<Person, "id" | "name">[];
  me: number;
  /** Titles of the chats being read, when there are several. */
  chats: string[];
}

/** Everything that can be tapped in answer to a question. */
export function optionsFor(ask: Ask, { people, me, chats }: Pickable): { value: string; label: string }[] {
  const names = ask.people ? people.filter((p) => ask.people === "everyone" || p.id !== me) : [];
  return [
    ...names.map((p) => ({ value: p.name, label: p.id === me ? "Me" : p.name })),
    ...(ask.chats ? chats : []).map((title) => ({ value: title, label: title })),
    ...(ask.choices ?? []).map((choice) => ({ value: choice, label: choice })),
  ];
}

const LONGEST_ANSWER = 1500;

/** Keeps answers to questions this report really asks, and drops everything else. This is what a stranger's browser sent. */
export function readAnswers(given: unknown, asks: Ask[], pickable: Pickable): Answer[] {
  const list: unknown[] = Array.isArray(given) ? given.slice(0, 20) : [];
  return asks.flatMap((ask) => {
    const found = list.find((a): a is Record<string, unknown> => typeof a === "object" && a !== null && (a as Answer).ask === ask.id);
    if (!found) return [];
    const allowed = optionsFor(ask, pickable).map((o) => o.value);
    const picks = Array.isArray(found.picks) ? allowed.filter((v) => (found.picks as unknown[]).includes(v)).slice(0, ask.most ?? 1) : [];
    const words = ask.words && typeof found.words === "string" ? found.words.trim().slice(0, LONGEST_ANSWER) : "";
    return picks.length || words ? [{ ask: ask.id, question: ask.question, picks, words, ...(ask.lasting && { lasting: true }) }] : [];
  });
}

/** The first question that can't be skipped and hasn't been answered. */
export const unanswered = (asks: Ask[], answers: Pick<Answer, "ask" | "picks" | "words">[]): Ask | undefined =>
  asks.find((ask) => ask.needed && !answers.some((a) => a.ask === ask.id && (a.picks.length > 0 || a.words.trim())));

/** An answer on one line, for a writer or for reading back. */
export function sayAnswer({ picks, words }: Pick<Answer, "picks" | "words">): string {
  return [picks.join(", "), words && (picks.length ? `“${words}”` : words)].filter(Boolean).join(". ");
}

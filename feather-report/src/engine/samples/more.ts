import type { FollowUpId } from "../followups";
import type { WriterId } from "../writers";

/** A follow-up about one of the made-up chats, with what its made-up reader answered first. */
export interface SampleFollowUp {
  about: FollowUpId;
  writer: WriterId;
  told: { ask: string; picks?: string[]; words?: string }[];
  report: string;
}

export const noraMore: SampleFollowUp[] = [
  {
    about: "love",
    writer: "margot",
    told: [
      { ask: "feel", picks: ["Being remembered"], words: "When he knows what day something is" },
      { ask: "more", picks: ["Hearing it"] },
      { ask: "are", picks: ["Together"] },
      { ask: "off", picks: ["We see each other a lot"] },
      { ask: "wrong", words: "I wasn’t annoyed about Kevin. I laughed out loud in the queue at a garden centre." },
    ],
    report: String.raw`TITLE: Nobody signed for the coffee
DEK: You look after each other all the time, and hardly ever tell the other one that it arrived.

You told me two things about yourself, Nora. You feel cared for when you're remembered, and you'd like to hear it more often. I read everything the two of you have written with those in mind. The first you already have, and more of it than you know. About the second you're right.

I think both have the same cause. **You and Eli leave things on each other's step all year round, and hardly ever say that they arrived.** There's some good coffee from March that nobody has mentioned since. There's a dog from June that made you laugh out loud in public. Frank put it down as the smallest laugh you own, and I expect Eli did as well.

## You leave it on the step

On 7 March you asked him whether he wanted anything from the big shop, and nothing came back. That evening you wrote again.

[[77]]

Four days later you found out why he'd been quiet, and by then nobody was going to bring up coffee. I'd like to bring it up. You had bought it for somebody who hadn't replied to you in five hours, and it went into the cupboard without a word from anyone. That's how you do it. You bring something, and you take the thank-you out of his hands before he can reach for it.

[[86, 89, 133 | March, March and August.]]

The first two were mercy. He was frightened, and you left him room. By August you were the one asking for something, and you still held the door open for him to leave. **He stayed, and I hope you noticed that as well as I did.**

## He keeps what you say

You'd like someone to know what day something is. So on the morning of 12 September, a Saturday, this is what he was doing at five past nine.

[[151-154]]

You wrote "you remembered" as though you'd caught him at something. That afternoon he came back to ask how it had gone.

[[156-159 | He made that joke on the day you got the job, nine months before.]]

Eli hardly ever writes down how he feels, and he never loses anything you've said. He went looking for the retired judge a year to the day after he first showed him to you. And this morning, when you pointed out that the pasta had been his idea, he reached all the way back to February for the thing he'd said about your shelf, and used it on himself.

[[190-193]]

**You're being remembered constantly. It comes dressed as a joke, which is why it gets past you.**

## What you'd like to hear

You wish you heard it more. I counted, so that you'd have something better than a feeling to go on.

[[stat | 3 | messages with "love you" in them, in fifteen months. Two of them are yours.]]

The first one was his. It was a Tuesday, a year ago this week, the night before you got the job.

[[45-50]]

He hasn't written it since. You have, in August, in the middle of the longest message in the chat, with something difficult on either side of it.

When Eli has something tender to say, he sends his father in first. At Christmas his dad said hi. In March, from a hospital bed, his dad was asking for The Accountant. On 18 October his dad wanted you there for Christmas, and this time somebody came in behind him.

[[165-167]]

"I want you there" has a whole sentence to itself. He put it between his dad and your mum, where it could pass for part of the arrangements, and you answered with a timetable. It was a good timetable. It also means that the nearest he has come since last December went by without a word from you.

## What happened to Kevin

On 6 June you told Eli that you didn't want to do this over text. The next morning he sent you a photo.

[[125-126 | Two hours and three quarters apart.]]

You tell me you laughed out loud in the queue at a garden centre. I believe you, and I'm glad. But he had upset you the evening before, he sent the best thing he had, and what came back was two letters. As far as I can tell he still doesn't know that it worked.

So he never mentioned the coffee, and you never mentioned the queue. Yours can be put right today, while he has flour on his hands.

[[draft | I never told you. when you sent kevin I laughed out loud in the queue at the garden centre]]

[[card | Nora | pelican | Arrives carrying something | Puts it down, says you needn't thank her, and has gone before you can.]]
[[card | Eli | magpie | Keeps everything you say | Brings it back months later to see if you still know it.]]

[[verdict | You asked to be remembered, and you are. You asked to hear it, and there you've had less than you should. Tell him so in as many words. The last time you told him what you wanted, he asked about breakfast an hour later and he has been asking you things ever since. And when something of his arrives, sign for it. He can't see your face when the dog comes through.]]

NEXT: What does he think I mean when I say it's fine?
NEXT: Do we only talk properly when something has gone wrong?
NEXT: What am I still not asking him for?
`,
  },
  {
    about: "say",
    writer: "bruce",
    told: [
      { ask: "aim", picks: ["Ask for something"] },
      { ask: "tried", words: "Nothing yet. Last time it was one of Priya’s things I ended up telling everyone he was at work." },
      { ask: "sound", picks: ["Direct", "Light"] },
      { ask: "off", words: "Priya is having people round on the 19th and I want him there" },
    ],
    report: String.raw`TITLE: One promise is still open
DEK: Eli has made good on Porto, the pasta and turning up on time. Nobody has mentioned Priya's since May, so you're going to.

I went through everything Eli has said he'd do and checked what became of it. Porto is booked, with dates. He's bringing flour at twelve. When he says he's leaving now, he leaves now and sends you his shoes. The shelf you put up yourself. That leaves one.

[[111-114]]

"Next one. I promise." That was twenty-nine weeks ago, and there hasn't been a next one in this chat. Now you tell me that Priya's having people round on the 19th and you want him there. **That's the next one, and this time you're the one who asks.**

## What went wrong in May

You had brought it up for the first time a week before.

[[108-110]]

Priya's asking. Then Priya needs numbers. You don't come into it until the very end, when you write "I'd still like you there", and by then he has already said no. You did the same in February. He was late for dinner, and it was your mum who wanted to know where he was.

In August it went differently. "I'd like to be asked something back." That's your own sentence with one thing in it, and an hour later he was asking what you wanted for breakfast. **He does better when it's you who's asking.** Once isn't proof, but it's the best evidence you've got.

## Send this

[[draft | priya's is on the 19th and I want you there. in may you said next one. this is next one]]

It sounds like you: no capitals, no run-up, one small dig. He can take a dig. You told him the shelf had been in the hall since October and he told you it was settling in. And "I want you there" is his own line. He used it on you in October, about Christmas, and you said yes in four minutes.

Send it whenever you like. You've written first twice since the start of August, and he answered in five minutes and then in one. That's not much to go on, and it's a lot better than April.

If you lose your nerve, send the short one. It's the braver of the two, because it doesn't explain itself.

[[draft | priya's. the 19th. you and me]]

## What to leave out

You both know how May ended. You got home late from Priya's and told him.

[[115-117]]

You covered for him, and he thanked you in the morning. That one's closed, so:

- **Leave out the night itself.** Bring it up now and it's a bill.
- **Leave out Priya.** She can do her own numbers.
- **Leave out "you don't have to".** It was right in March, when he was standing in a hospital corridor. This is a party. If he wants to get out of it he can find his own way to the door.

## When he answers

- **If it's yes,** write "good" and stop typing.
- **If it's "can I let you know",** you've had that one before. In April it was "let me check work first", and Porto took until November. Say "yes, by wednesday", and on Wednesday ask once.
- **If it's no,** don't write "it's fine". Ask him what would make it a yes. In May he told you he wasn't great company, and nobody followed that up, him included.

Go either way. You like these people. If somebody asks where he is, say he didn't come. You go out with him. You don't run his press office.

[[verdict | Be the one who's asking. One thing, one date, one message, then put the phone in a drawer and go and get flour on something. Since August he's done what he said he'd do. Give him this one to do.]]

NEXT: Do I always let somebody else do the asking?
NEXT: What is he like with my friends, going by this?
NEXT: How do I stop saying it's fine?
`,
  },
];

export const quizMore: SampleFollowUp[] = [
  {
    about: "case",
    writer: "frank",
    told: [
      { ask: "case", words: "Why do we keep losing to Les Quizerables by one point?" },
      { ask: "suspect", picks: ["Tobes"] },
      { ask: "know", words: "Marcie holds the pen. Nobody else is allowed to touch it." },
      { ask: "wrong", words: "Marcie says calling us “procedural” was uncalled for" },
    ],
    report: String.raw`TITLE: "Someone changed it," said the one with the pen
DEK: Tobes is cleared, Dev. Marcie isn't going to like the rest of this.

You lost to Les Quizerables by one point on 15 January and by one point on 5 February. On 26 March you came second by one point and didn't say who to, and I think we can guess. The last two both went on the painter of The Scream, seven weeks apart to the day, which is the sort of luck a team should be able to use.

You named Tobes. You also told me something that isn't in the chat: Marcie holds the pen, and nobody else is allowed to touch it. I wrote that down. **Three points are missing, and each time somebody at your table had the answer.**

## The one who's never there

I always start with whoever isn't in the room. Big Gareth has written "next week defo" on four Thursdays, and Les Quizerables play on Thursdays. On the night you finally won, he wrote to say how gutted he was thirteen minutes after the result. I had quite a good theory going, and then Marcie put it to him.

[[136-138 | 26 March, under questioning.]]

I've dropped it. To play for Les Quizerables you'd have to be able to find the pub.

## Tobes

He doesn't deny much. About Lake Titicaca he said it could be any lake. About Canberra he said Sydney was bigger. On 5 February, with the point gone and Marcie in no mood, he was no more careful.

[[61-65]]

"It sounded made up" is the best confession in the file, and I nearly closed it there. But all Tobes does is talk. Saying Sydney out loud is free. **It costs you a point when it's written down, and Tobes hasn't got a pen.**

## "Someone"

Go back to 22:54 that night. "We had Munch. Someone changed it." I spent my working life among other people's letters, and "someone" is nearly always the person writing.

Only one of you can change an answer, and she changed it. She had probably been told to, loudly, with the quizmaster already on the next question, and I don't think she meant any harm by it. But six minutes later she wrote this.

[[66]]

That's the case solved, in ten words, by the person who did it. Then seven weeks went by.

[[141-143]]

She has asked you to ask me to take back "procedural". Happily. It was far too vague.

## What your spreadsheet has no column for

On 29 January you told the others that you'd made a spreadsheet of your weak rounds.

[[45-50]]

So there's a column for Tobes and one for every decade. From what Marcie says of it, there's nowhere to put who was *right*. If there were, you'd have seen the name by February. Ines had Titicaca on a beer mat on 8 January. She said Munch on 5 February. The one night you won, she stood up. **You've been keeping careful records of the wrong thing.**

[[card | Tobes | duck | Cleared | Wrong out loud, which is allowed. Somebody else wrote it down.]]
[[card | Big Gareth | cuckoo | Perfect alibi | Has one for every Thursday since January.]]
[[card | Marcie | magpie | Held the pen | Knows exactly what went wrong, from about half past ten onwards.]]
[[card | Ines | heron | The witness nobody called | Was sitting there the whole time.]]

[[verdict | It was Marcie, with the pen. I'm eighty per cent sure, because I wasn't there and pens get borrowed. Last time I told you to ask Ines before the sheet goes in. Having looked into it, I don't think that's enough. Give Ines the pen. Marcie can sit next to her and check the spelling.]]

NEXT: What would Ines say about us if anyone asked her?
NEXT: Has Big Gareth ever been to this pub?
NEXT: Why does Tobes say five minutes when it's nine?
`,
  },
];

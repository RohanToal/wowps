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

## You leave it on the step

On 7 March you went to the big shop.

[[76-77]]

He didn't answer, and four days later you found out why. By then nobody was going to bring up coffee. I'd like to bring it up. You bought it for somebody who hadn't replied to you in five hours, and it went into the cupboard without a word from anyone.

That's how you do it, Nora. You bring something, and you take the thank-you out of his hands before he can reach for it.

[[86, 89, 133 | March, March and August.]]

The first two were mercy. He was frightened, and you left him room. By August you were the one asking for something, and you still held the door open for him to leave. He stayed. I hope you noticed that as well as I did.

## He keeps what you say

You told me you feel cared for when you're remembered, when he knows what day something is. I went looking for the times he's done it.

[[151-154]]

You wrote "you remembered" as though you'd caught him at something. That afternoon he came back to ask how it had gone.

[[156-159 | He made that joke on the day you got the job, nine months before.]]

Eli hardly ever writes down how he feels, and he never loses anything you've said. He went looking for the retired judge a year to the day after he first showed him to you. And this morning, when you pointed out that the pasta had been his idea, he reached all the way back to February for the thing he'd said about your shelf, and used it on himself.

[[190-193]]

You're being remembered constantly. It comes dressed as a joke, which is why it gets past you.

## What you'd like to hear

You wish you heard it more. I counted, so you'd have something better than a feeling to go on.

[[stat | 3 | messages with "love you" in them, in fifteen months. Two of them are yours.]]

The first one was his.

[[45-50 | A Tuesday, a year ago this week.]]

He hasn't written it since. You have, in August, in the middle of the longest message in the chat, with something difficult on either side of it.

When Eli has something tender to say, he sends his father in first. At Christmas his dad said hi. In March, from a hospital bed, his dad was asking for The Accountant. So look at October again.

[[165-167]]

His father goes first, as usual, and then Eli walks in behind him. "I want you there" has a whole sentence to itself. He put it between his dad and your mum, where it could pass for part of the arrangements, and you answered with a timetable. It was a good timetable. It also means that the nearest he's come since last December went by without a word from you.

## What happened to Kevin

Frank thought the photo of Kevin had annoyed you. You tell me you laughed out loud in the queue at a garden centre.

[[125-126 | Two hours and three quarters apart.]]

I believe you, and I'm glad. But Eli had upset you the evening before, and he sent the best thing he had, and what came back was two letters. As far as I can tell he still doesn't know it worked.

So he never mentioned the coffee, and you never mentioned the queue. Yours can be put right this afternoon.

[[draft | I never told you. when you sent kevin I laughed out loud in the queue at the garden centre]]

## Who you are to each other

[[card | Nora | pelican | Arrives carrying something | Puts it down, says you needn't thank her, and has gone before you can.]]
[[card | Eli | magpie | Keeps everything you say | Brings it back months later to see if you still know it.]]

[[verdict | You asked to be remembered, and you are. You asked to hear it, and there you've had less than you should. Tell him so in as many words. The last time you told him what you wanted, he asked about breakfast an hour later and he's been asking you things ever since. And when something of his arrives, sign for it. He can't see your face when the dog comes through.]]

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

## The list

I went through everything Eli said he'd do and checked what became of it. Porto is booked, with dates. He's bringing flour at twelve. When he says he's leaving now, he leaves now and sends you his shoes. You put the shelf up yourself. That leaves this.

[[111-114 | 17 May.]]

"Next one. I promise." That was twenty-nine weeks ago. There hasn't been a next one in this chat, and neither of you has brought it up. Now you tell me Priya's having people round on the 19th. That's the next one.

## What went wrong in May

[[108-110]]

Look at who's asking. Priya's asking. A week later "she needs numbers". You don't come into it until the very end, when you write "I'd still like you there", and by then he has already said no. You did it in February too. He was late for dinner, and it was your mum who wanted to know where he was.

Now look at August. "I'd like to be asked something back." It's your sentence and it has one thing in it. An hour later he was asking what you wanted for breakfast.

So this one comes from you, and it has the date in it.

## Send this

[[draft | priya's is on the 19th and I want you there. in may you said next one. this is next one]]

It sounds like you: no capitals, no run-up, one small dig. He can take a dig. You told him the shelf had been in the hall since October and he told you it was settling in. "I want you there" is his own line. He used it on you about Christmas, and you said yes in four minutes.

Send it whenever you like. You've written first twice since the start of August, and he answered in five minutes and then in one. That's not much to go on, and it's a lot better than April.

If you lose your nerve, send the short one. It's the braver of the two, because it doesn't explain itself.

[[draft | priya's. the 19th. you and me]]

## What to leave out

Priya. She can do her own numbers.

The night itself. He knows how that went.

[[115-117]]

You covered for him and he thanked you in the morning. Bring it up now and it's a bill.

And leave out "you don't have to". It was right in March, when he was standing in a hospital corridor. This is a party. If he wants to get out of it he can find his own way to the door.

## When he answers

If it's yes, write "good" and stop typing.

If it's "can I let you know", you've had that one before. In April it was "let me check work first", and Porto took until November. Say "yes, by wednesday". On Wednesday, ask once.

If it's no, don't write "it's fine". Ask him what would make it a yes. In May he told you he wasn't great company, and nobody followed that up, him included.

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

## The facts

You lost to Les Quizerables by one point on 15 January and by one point on 5 February. On 26 March you came second by one point and didn't say who to. I think we can guess.

[[31-35 | 15 January.]]

On 5 February it was the painter of The Scream. On 26 March it was the painter of The Scream again, seven weeks later to the day, which is the sort of luck a team should be able to use.

You named Tobes. You also told me something that isn't in the chat: Marcie holds the pen, and nobody else is allowed to touch it. I wrote that down.

## The one who's never there

I always start with whoever isn't in the room. Big Gareth has written "next week defo" on four Thursdays, and Les Quizerables play on Thursdays. On the night you finally won, he wrote to say how gutted he was thirteen minutes after the result. I had quite a good theory going.

[[136-138 | 26 March, under questioning.]]

I've dropped it. To play for Les Quizerables you'd have to be able to find the pub.

## Tobes

He doesn't deny much. About Lake Titicaca he said it could be any lake. About Canberra he said Sydney was bigger. About Munch he said this.

[[61-65]]

"It sounded made up" is the best confession in the file and I nearly closed it there. But all Tobes does is talk. Saying Sydney out loud is free. It costs you a point when it's written down, and Tobes hasn't got a pen.

## "Someone"

Go back to 22:54. "We had Munch. Someone changed it."

I spent my working life among other people's letters, and "someone" is nearly always the person writing.

Only one of you can change an answer, and she changed it. She had probably been told to, loudly, with the quizmaster already on the next question. I don't think she meant any harm. But six minutes later she wrote this.

[[66]]

That's the case solved, in ten words, by the person who did it. Then seven weeks went by.

[[141-143]]

She has asked you to ask me to take back "procedural". Happily. It was far too vague.

## Something about the paperwork

[[45-50]]

Dev, your spreadsheet has a column for Tobes and one for every decade. From what Marcie says of it, there's nowhere to put who was *right*. If there were, you'd have seen the name by February. Ines had Titicaca on a beer mat on 8 January. She said Munch on 5 February. The one night you won, she stood up.

## The suspects

[[card | Tobes | duck | Cleared | Wrong out loud, which is allowed. Somebody else wrote it down.]]
[[card | Big Gareth | cuckoo | Perfect alibi | Has one for every Thursday since January.]]
[[card | Marcie | magpie | Held the pen | Knows exactly what went wrong, from about half past ten onwards.]]
[[card | Dev | rooster | Kept the wrong records | An excellent spreadsheet of the wrong thing.]]
[[card | Ines | heron | The witness nobody called | Was sitting there the whole time.]]

[[verdict | It was Marcie, with the pen. I'm eighty per cent sure, because I wasn't there and pens get borrowed. Last time I told you to ask Ines before the sheet goes in. Having looked into it, I don't think that's enough. Give Ines the pen. Marcie can sit next to her and check the spelling.]]

NEXT: What would Ines say about us if anyone asked her?
NEXT: Has Big Gareth ever been to this pub?
NEXT: Why does Tobes say five minutes when it's nine?
`,
  },
];

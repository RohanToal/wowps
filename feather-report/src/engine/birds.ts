/** Everyone in a report is given a bird. The drawings live in src/ui/Bird.tsx. */
export const SPECIES = {
  magpie: "collects things people said and brings them back later",
  hen: "looks after everyone, whether or not they asked",
  peacock: "performs, and checks who is watching",
  owl: "up at 2am, sees everything",
  swan: "calm on top, paddling hard underneath",
  seagull: "loud, turns up when there is something to take",
  cuckoo: "lets others do the work and enjoys the nest",
  parrot: "repeats, echoes, agrees",
  duck: "nothing sticks, everything runs off",
  crow: "never forgets a face or a favour",
  woodpecker: "keeps knocking until someone answers",
  robin: "small, sweet, fiercely territorial",
  heron: "stands very still and says one thing a week",
  ostrich: "head in the sand",
  penguin: "devoted, a little formal, will walk a very long way",
  rooster: "announces the day to people who are asleep",
  flamingo: "stands out, and knows it",
  pelican: "keeps everything, gives it back at odd moments",
  swallow: "goes off, always comes back",
  stork: "arrives with news, usually somebody else's",
} as const;

export type Species = keyof typeof SPECIES;

export const isSpecies = (s: string): s is Species => Object.hasOwn(SPECIES, s);

/** For screens that need a bird before anyone has been assigned one. */
export const CAST: Species[] = [
  "magpie",
  "swan",
  "hen",
  "owl",
  "seagull",
  "robin",
  "peacock",
  "heron",
  "crow",
  "duck",
  "parrot",
  "woodpecker",
  "penguin",
  "cuckoo",
  "rooster",
  "ostrich",
  "flamingo",
  "swallow",
  "pelican",
  "stork",
];

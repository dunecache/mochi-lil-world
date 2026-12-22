export type Language = "en" | "fr" | "ar";

export interface MemoryCard {
  title: string;
  text: string;
}

export const gift: {
  herName: string;
  fromName: string;
  memories: MemoryCard[];
  letter: string;
  language: Language;
} = {
  herName: "TODO_HER_NAME",
  fromName: "TODO_YOUR_NAME",
  memories: [
    { title: "TODO_TITLE", text: "TODO_MEMORY_OR_COMPLIMENT" },
    { title: "TODO_TITLE", text: "TODO" },
    { title: "TODO_TITLE", text: "TODO" },
    { title: "TODO_TITLE", text: "TODO" },
    { title: "TODO_TITLE", text: "TODO" },
    { title: "TODO_TITLE", text: "TODO" },
  ],
  letter:
    "I made this tiny world because I wanted to give you something a little different. " +
    "I hope it makes you smile whenever you visit.",
  language: "en",
};

export function giftHasPlaceholders(): boolean {
  const texts = [
    gift.herName,
    gift.fromName,
    gift.letter,
    ...gift.memories.flatMap((m) => [m.title, m.text]),
  ];
  return texts.some((t) => t.includes("TODO_"));
}

// Chat texts (bot, push, share message, story caption). Warm, with emojis.
// The Mini App UI and the story card canvas stay emoji-free.
import { milestoneState, WISH_UNLOCK } from "./mahalla";

/** The owner's own share message: a first-person invitation. */
export function ownerInvite(questions: number): string {
  return `🏡 Mahallamga kirib ko'ring!\n\nO'zim haqimda ${questions} ta savolga javob berdim 😊 Meni qanchalik bilasiz? 🤔\nKo'p topsangiz, devor-darmiyon qo'shnim bo'lasiz 🤝💛`;
}

/** A friend who played shares their score and invites to their own mahalla. */
export function friendInvite(owner: string, score10: number): string {
  return `🎯 Men ${owner}ni ${score10}/10 bildim!\n\n🏡 Endi siz mahallamga kirib ko'ring. Meni qanchalik bilasiz? 😊💛`;
}

/** Push to the owner after each play. */
export function pushText(name: string, score10: number, tier: string, neighbours: number): string {
  const head = `🏡 ${name} mahallangizga ko'chib keldi!\n🎯 ${score10}/10 · ${tier.toLowerCase()}`;
  if (neighbours === WISH_UNLOCK) return `${head}\n\n🫖 Choyxona ochildi! Endi qo'shnilaringiz tilaklarini o'qishingiz mumkin 💌`;
  const next = milestoneState(neighbours).next;
  if (neighbours < WISH_UNLOCK && next) return `${head}\n\n🫖 Choyxona ochilishiga yana ${next.left} ta qo'shni qoldi. Do'stlaringizni chaqiring 🤗`;
  return `${head}\n\n💌 Yangi tilak ham bor, o'qib chiqing 😊`;
}

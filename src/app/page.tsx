import { FriendSubscribe } from "@/components/FriendSubscribe";

export default function HomePage() {
  const vapidPublicKey = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY || "";
  return <FriendSubscribe vapidPublicKey={vapidPublicKey} />;
}

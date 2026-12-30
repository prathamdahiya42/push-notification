import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "PingBox Admin",
  description: "Send instant push notifications from your phone.",
  manifest: "/admin-manifest.json",
  appleWebApp: {
    capable: true,
    statusBarStyle: "black-translucent",
    title: "PingBox Admin",
  },
};

export default function AdminLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return children;
}

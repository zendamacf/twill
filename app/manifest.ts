import type { MetadataRoute } from "next";

/** Lets a phone or computer install Twill as an app. Nothing is kept for use offline, because the photos are private. */
export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Twill",
    short_name: "Twill",
    description: "A catalog of the clothes you own.",
    start_url: "/",
    display: "standalone",
    background_color: "#eef1f5",
    theme_color: "#1d3167",
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png" },
      { src: "/icons/maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}

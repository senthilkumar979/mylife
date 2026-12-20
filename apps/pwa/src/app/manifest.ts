import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "MyLife",
    short_name: "MyLife",
    description: "A calm, personal space for routines, tasks and ideas.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f5f5fa",
    theme_color: "#20233d",
    categories: ["productivity", "lifestyle"],
    icons: [{ src: "/icons/icon.svg", sizes: "any", type: "image/svg+xml", purpose: "any maskable" }]
  };
}

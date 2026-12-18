import type { MetadataRoute } from "next";

// Makes the app installable to a phone's home screen (Progressive Web App).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "NuttKracker",
    short_name: "NuttKracker",
    description: "Household bills, debts and reminders",
    start_url: "/app",
    display: "standalone",
    background_color: "#fafaf7",
    theme_color: "#7c2d12",
    icons: [{ src: "/icon.svg", sizes: "any", type: "image/svg+xml" }],
  };
}

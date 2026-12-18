// Web-app entry point to the database. "server-only" makes the build fail if
// this is ever imported into code that would ship to the browser.
import "server-only";
export * from "./core";

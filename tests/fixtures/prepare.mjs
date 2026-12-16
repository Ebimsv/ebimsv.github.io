import console from "node:console";
import { populatedFixtures, temporaryCheckout } from "./writing.mjs";
const setup = temporaryCheckout();
populatedFixtures(setup);
console.log(JSON.stringify(setup));

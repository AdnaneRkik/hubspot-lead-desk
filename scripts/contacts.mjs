// The page and the server use the same made-up customers.
import { readFileSync, writeFileSync } from "node:fs";
const list = JSON.parse(readFileSync("public/contacts.json", "utf8"));
writeFileSync("functions/_lib/leads/contacts.js", `// The five made-up customers. Built from public/contacts.json by npm run page.\nexport const CONTACTS = ${JSON.stringify(list, null, 1)};\n`);

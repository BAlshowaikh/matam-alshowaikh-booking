const crypto = require("crypto");

process.stdin.setEncoding("utf8");
process.stdout.write("Password: ");
let password = "";
process.stdin.on("data", chunk => {
  password += chunk;
});
process.stdin.on("end", () => {
  password = password.trim();
  if (!password) {
    console.error("\nPassword cannot be empty");
    process.exit(1);
  }
  const salt = crypto.randomBytes(16).toString("base64");
  const hash = crypto.scryptSync(password, Buffer.from(salt, "base64"), 64).toString("base64");
  console.log(`\nscrypt$${salt}$${hash}`);
});

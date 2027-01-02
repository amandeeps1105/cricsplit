/** Help's questions on the website, in groups so they can be scanned. A new question goes in one of them (src/lib/website.test.ts checks). */
export const FAQ_GROUPS: [name: string, questions: string[]][] = [
  ["Paying", [
    "When do I owe money?",
    "How do I pay?",
    "Where do I find the UTR?",
    "I paid in cash. What do I do?",
    "I sent a payment with a mistake. Can I change it?",
    "I paid for the latest match, but an older one shows as paid. Why?",
    "Can I share a screenshot straight to CricSplit?",
    "What if the same payment is used twice?",
    "Who sees my payment screenshot?",
    "What is Form?",
    "The team owes me money. When do I get it?",
  ]],
  ["Matches and costs", [
    "How is a match's cost split?",
    "The amount is wrong, or I didn't play.",
    "What does writing off mean?",
    "My captain asked who's playing. What do I do?",
    "I'm the captain. How do I ask who's playing?",
  ]],
  ["Teams", [
    "How do I join my team?",
    "I'm a captain. How do I start my team?",
    "Can I run more than one team?",
  ]],
  ["Your account", [
    "What's the bell at the top?",
    "Who can see my number and UPI ID?",
    "How do I change my number?",
    "How do I change my email or UPI ID?",
    "Someone changed my number, email or UPI ID. What do I do?",
    "How do I delete my account?",
  ]],
];

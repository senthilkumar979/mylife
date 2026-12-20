// MyLife Quick View — Scriptable widget
// 1. Replace YOUR_FIREBASE_PROJECT_ID below.
// 2. Run once and paste the token generated in MyLife > Settings & portability.
// The token is stored in Scriptable Keychain, not in this script.
const TOKEN_KEY = "mylife_scriptable_token";
const ENDPOINT = "https://europe-west1-YOUR_FIREBASE_PROJECT_ID.cloudfunctions.net/scriptableRead";

async function getToken() {
  if (Keychain.contains(TOKEN_KEY)) return Keychain.get(TOKEN_KEY);
  const alert = new Alert();
  alert.title = "Connect MyLife";
  alert.message = "Paste the one-time token generated in the MyLife PWA.";
  alert.addSecureTextField("Scriptable token");
  alert.addAction("Save token");
  alert.addCancelAction("Cancel");
  if (await alert.presentAlert() === -1) return null;
  const token = alert.textFieldValue(0).trim();
  if (!token) return null;
  Keychain.set(TOKEN_KEY, token);
  return token;
}

const widget = new ListWidget();
widget.backgroundColor = new Color("#20233D");
widget.setPadding(16, 16, 16, 16);
try {
  const token = await getToken();
  if (!token) throw new Error("No MyLife token was provided.");
  const request = new Request(ENDPOINT);
  request.headers = { Authorization: `Bearer ${token}` };
  request.timeoutInterval = 20;
  const data = await request.loadJSON();

  const heading = widget.addText("MYLIFE");
  heading.font = Font.boldSystemFont(10);
  heading.textColor = new Color("#BEB8E8");
  widget.addSpacer(8);

  const title = widget.addText("Today at a glance");
  title.font = Font.boldSystemFont(17);
  title.textColor = Color.white();
  widget.addSpacer(12);

  const rows = [
    ["ROUTINES", (data.routines || []).filter(x => x.data?.completed).length, (data.routines || []).length],
    ["OPEN TASKS", (data.tasks || []).filter(x => !x.data?.isCompleted).length, ""],
    ["CAPTURES", (data.captures || []).length, ""]
  ];
  for (const [label, value, total] of rows) {
    const line = widget.addStack();
    line.centerAlignContent();
    const left = line.addText(label);
    left.font = Font.mediumSystemFont(9);
    left.textColor = new Color("#BFC0D0");
    line.addSpacer();
    const right = line.addText(total === "" ? String(value) : `${value}/${total}`);
    right.font = Font.boldSystemFont(15);
    right.textColor = Color.white();
    widget.addSpacer(8);
  }
  widget.addSpacer();
  const footer = widget.addText("Updated " + new Date(data.generatedAt).toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }));
  footer.font = Font.systemFont(9);
  footer.textColor = new Color("#BFC0D0");
  widget.refreshAfterDate = new Date(Date.now() + 15 * 60 * 1000);
} catch (error) {
  const title = widget.addText("MyLife");
  title.font = Font.boldSystemFont(16);
  title.textColor = Color.white();
  widget.addSpacer(8);
  const message = widget.addText(String(error.message || error));
  message.font = Font.systemFont(11);
  message.textColor = new Color("#F3B4B7");
}
Script.setWidget(widget);
Script.complete();

import { useEffect, useRef, useState, type FormEvent } from "react";

import sealed from "./sealed-letter.json";

const questions = [
  ["你的生日是？", "3月", "5月", "7月", "9月"],
  ["以下你最喜欢用的Emoji是？", "🙃", "😭", "🤔", "😪"],
  ["你很喜欢的一个诗人/词人是？", "李白", "李商隐", "李煜", "王安石"],
  ["你曾经用过的网名是？", "锦鲤", "半岛铁盒", "祈", "祈愿"],
  ["你的口头禅是？", "是这样的。", "嗯嗯。", "我没招了。", "嗯对。"],
  ["你高一最弱势的学科是？", "语文", "数学", "英语", "物理"],
];

const attemptKey = "letter-quiz-attempts-v1";
const fiveMinutes = 5 * 60_000;
const oneHour = 60 * 60_000;

function decode(value: string) {
  return Uint8Array.from(atob(value), char => char.charCodeAt(0));
}

async function openLetter(answers: string) {
  const hash = await crypto.subtle.digest("SHA-256", new TextEncoder().encode(answers));
  const key = await crypto.subtle.importKey("raw", hash, "AES-GCM", false, ["decrypt"]);
  try {
    const bytes = await crypto.subtle.decrypt({ name: "AES-GCM", iv: decode(sealed.iv) }, key, decode(sealed.body));
    return new TextDecoder().decode(bytes);
  } catch (error) {
    if (error instanceof DOMException && error.name === "OperationError") return "";
    throw error;
  }
}

export default function LetterQuiz() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [letter, setLetter] = useState("");
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);
  const attempts = useRef<number[]>([]);
  const locked = useRef(false);
  const heading = useRef<HTMLHeadingElement>(null);
  useEffect(() => { if (letter) heading.current?.focus(); }, [letter]);
  useEffect(() => {
    if (!until) return;
    const timer = window.setInterval(() => {
      const time = Date.now();
      setNow(time);
      if (time >= until) { setUntil(0); setMessage("现在可以再次提交。"); }
    }, 500);
    return () => clearInterval(timer);
  }, [until]);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (locked.current || Date.now() < until) return;
    const answers = Array.from(event.currentTarget.querySelectorAll<HTMLInputElement>("input:checked"), input => input.value).join("");
    locked.current = true;
    setBusy(true);
    setMessage("");
    try {
      if (!globalThis.crypto?.subtle) {
        setMessage("此浏览器无法解锁信件，请用支持网页加密的浏览器通过 HTTPS 打开本页。");
        return;
      }
      const time = Date.now();
      let history = attempts.current;
      try {
        const stored: unknown = JSON.parse(localStorage.getItem(attemptKey) || "null");
        if (Array.isArray(stored)) history = [...new Set([...history, ...stored.filter((t): t is number => typeof t === "number")])];
      } catch { /* Storage may be unavailable in private browsing. */ }
      history = history.filter(t => t > time - oneHour && t <= time).sort((a, b) => a - b);
      const recent = history.filter(t => t > time - fiveMinutes);
      const allowed = recent.length < 3 && history.length < 10;
      if (allowed) {
        history.push(time);
        recent.push(time);
        attempts.current = history;
        try { localStorage.setItem(attemptKey, JSON.stringify(history)); } catch { /* Keep this page's attempts in memory. */ }
      }
      setNow(time);
      setUntil(Math.max(recent.length >= 3 ? recent[recent.length - 3] + fiveMinutes : 0,
        history.length >= 10 ? history[history.length - 10] + oneHour : 0));
      if (allowed) {
        const content = await openLetter(answers);
        if (content) { setLetter(content); return; }
      }
      setMessage((allowed ? "答案有误。" : "已达到提交上限。") + "最近5分钟剩余 " +
        Math.max(0, 3 - recent.length) + " 次，最近1小时剩余 " + Math.max(0, 10 - history.length) + " 次。");
    } catch {
      setMessage("此浏览器未能解锁信件，请使用最新版浏览器重新打开。");
    } finally {
      locked.current = false;
      setBusy(false);
    }
  }

  return <section className="letter-quiz">
    <button className="button letter-toggle" aria-expanded={open} aria-controls="letter-panel" onClick={() => setOpen(!open)}>
      我是徐欣怡 <span aria-hidden="true">{open ? "−" : "+"}</span>
    </button>
    <div id="letter-panel" hidden={!open}>
      {letter ? <article className="personal-letter"><h2 ref={heading} tabIndex={-1}>给徐欣怡的信</h2>{letter.split("\n").map((p,i) => <p key={i}>{p}</p>)}</article> :
        <form onSubmit={submit}>
          <p>当前浏览器每5分钟最多提交3次，每小时最多提交10次。</p>
          {questions.map(([question, ...options], i) => <fieldset key={question}>
            <legend>{i+1}. {question}</legend>
            <div className="letter-options">{options.map((option,j) => <label key={option}>
              <input type="radio" required name={"q"+i} value={"ABCD"[j]} />
              <span>{"ABCD"[j]}. {option}</span>
            </label>)}</div>
          </fieldset>)}
          <button className="button primary" disabled={busy || until > now}>{busy ? "提交中…" : until > now ? Math.ceil((until-now)/1000)+" 秒后可提交" : "提交答案"}</button>
          <p role="status">{message}</p>
        </form>}
    </div>
  </section>;
}

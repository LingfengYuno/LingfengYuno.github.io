import { useEffect, useRef, useState, type FormEvent } from "react";

const questions = [
  ["你的生日是？", "3月", "5月", "7月", "9月"],
  ["以下你最喜欢用的Emoji是？", "🙃", "😭", "🤔", "😪"],
  ["你很喜欢的一个诗人/词人是？", "李白", "李商隐", "李煜", "王安石"],
  ["你曾经用过的网名是？", "锦鲤", "半岛铁盒", "祈", "祈愿"],
  ["你的口头禅是？", "是这样的。", "嗯嗯。", "我没招了。", "嗯对。"],
  ["你高一最弱势的学科是？", "语文", "数学", "英语", "物理"],
];

export default function LetterQuiz() {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [letter, setLetter] = useState("");
  const [until, setUntil] = useState(0);
  const [now, setNow] = useState(0);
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
    const data = new FormData(event.currentTarget);
    const answers = questions.map((_, i) => data.get("q" + i)).join("");
    locked.current = true;
    setBusy(true);
    try {
      const response = await fetch("https://lingfeng-yuno-guestbook.snowy-ray-5146.chatgpt.site/letter", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answers }), signal: AbortSignal.timeout(15000),
      });
      const result = await response.json();
      if (response.ok && result.letter) { setLetter(result.letter); return; }
      if ((!response.ok && response.status !== 429) || typeof result.shortLeft !== "number") throw Error();
      const reason = response.status === 429 ? "已达到提交上限。" : "答案有误。";
      setMessage(reason + "最近5分钟剩余 " + result.shortLeft + " 次，最近1小时剩余 " + result.hourLeft + " 次。");
      const time = Date.now();
      setNow(time);
      setUntil(result.retryAfter ? time + result.retryAfter * 1000 : 0);
    } catch {
      setMessage("未能取得提交结果，请稍后重试。");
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
          <p>每5分钟最多提交3次，每小时最多提交10次。</p>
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

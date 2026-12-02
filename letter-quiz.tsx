import { useEffect, useRef, useState, type FormEvent } from "react";

const questions = [
  ["你的生日是？", "3月", "5月", "7月", "9月"],
  ["以下你最喜欢用的Emoji是？", "🙃", "😭", "🤔", "😪"],
  ["你很喜欢的一个诗人/词人是？", "李白", "李商隐", "李煜", "王安石"],
  ["你曾经用过的网名是？", "锦鲤", "半岛铁盒", "祈", "祈愿"],
  ["你的口头禅是？", "是这样的。", "嗯嗯。", "我没招了。", "嗯对。"],
  ["你高一最弱势的学科是？", "语文", "数学", "英语", "物理"],
];

function postAnswers(answers: string): Promise<XMLHttpRequest> {
  return new Promise((resolve, reject) => {
    const request = new XMLHttpRequest();
    request.open("POST", "https://lingfeng-yuno-guestbook.snowy-ray-5146.chatgpt.site/letter");
    request.setRequestHeader("Content-Type", "application/json");
    request.timeout = 30000;
    request.onload = () => resolve(request);
    request.ontimeout = () => reject(new Error("提交超时，暂时无法确认结果。请稍后再试。"));
    request.onerror = () => reject(new Error("无法连接答题服务，请检查网络或切换网络后再试。"));
    request.send(JSON.stringify({ answers }));
  });
}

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
    const answers = Array.from(event.currentTarget.querySelectorAll<HTMLInputElement>("input:checked"), input => input.value).join("");
    locked.current = true;
    setBusy(true);
    setMessage("");
    try {
      const response = await postAnswers(answers);
      const ok = response.status >= 200 && response.status < 300;
      if (!ok && response.status !== 429) {
        setMessage("答题服务暂时无法处理提交（HTTP " + response.status + "），请稍后再试。");
        return;
      }
      const result = JSON.parse(response.responseText);
      if (ok && typeof result?.letter === "string" && result.letter) { setLetter(result.letter); return; }
      if (typeof result?.shortLeft !== "number" || typeof result.hourLeft !== "number") throw new SyntaxError();
      const reason = response.status === 429 ? "已达到提交上限。" : "答案有误。";
      setMessage(reason + "最近5分钟剩余 " + result.shortLeft + " 次，最近1小时剩余 " + result.hourLeft + " 次。");
      const time = Date.now();
      setNow(time);
      setUntil(result.retryAfter ? time + result.retryAfter * 1000 : 0);
    } catch (error) {
      setMessage(error instanceof SyntaxError ? "答题服务返回了无法识别的结果，请稍后再试。" :
        error instanceof Error ? error.message : "提交失败，请稍后再试。");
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

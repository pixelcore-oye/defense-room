import { useEffect, useMemo, useRef, useState, type FormEvent, type ReactNode } from 'react'
import { ArrowDown, ArrowRight, BadgeCheck, BookOpen, Check, CircleHelp, Clock3, FileText, GraduationCap, LockKeyhole, Menu, MessageCircle, Printer, RefreshCw, Send, ShieldCheck, Sparkles, Upload, X } from 'lucide-react'
import type { CSSProperties, KeyboardEvent } from 'react'
import * as pdfjsLib from 'pdfjs-dist'
import pdfWorker from 'pdfjs-dist/build/pdf.worker.min.mjs?url'
import { isSupabaseConfigured, supabase } from './supabaseClient'
import { DEPARTMENTS } from './departments'

pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorker

type Page = 'home' | 'upload' | 'defence' | 'report' | 'signin'
type Examiner = 'Methodology Examiner' | 'Evidence Examiner' | 'Impact Examiner'
type ChatMessage = { role: 'assistant' | 'user'; examiner?: Examiner; round: number; content: string; createdAt?: string }
type WeakTopic = { topic: string; why: string; revise: string }
type Scorecard = { score: number; summary: string; scores: { clarity: number; depth: number; evidence: number; confidence: number }; weak_topics: WeakTopic[] }
type Session = { id: string; title: string; department: string; institution?: string; status: 'in_progress' | 'complete'; round: number; messages: ChatMessage[]; scorecard?: Scorecard; projectText?: string; demo?: boolean; localDemo?: boolean }

const DEMO_MODE = import.meta.env.VITE_DEMO_MODE === 'true' || !isSupabaseConfigured
const EXAMINERS: Examiner[] = ['Methodology Examiner', 'Evidence Examiner', 'Impact Examiner']
const QUESTIONS = [
  'What specific gap in existing work led you to this project, and how did you confirm that the gap still matters in your department?',
  'Why was your chosen research design the best fit for answering your research question?',
  'How did you select your sample, and what does that choice mean for how far your findings can be applied?',
  'Which tool or instrument did you use to collect your data, and how did you check that it measured what you intended?',
  'Walk us through one key result and the evidence that supports your interpretation.',
  'What alternative explanation could account for your findings, and how did you consider it?',
  'What is the most important limitation of this work, and how would you address it in a follow-up study?',
  'If your department adopted your recommendation, what would change first and how would you know it worked?',
]
const SAMPLE_RESULT: Scorecard = { score: 78, summary: 'You explain the purpose of your work clearly and connect your findings to a practical need. Strengthen the way you justify your sampling choices and show how your evidence supports each conclusion.', scores: { clarity: 21, depth: 19, evidence: 17, confidence: 21 }, weak_topics: [{ topic: 'Sampling strategy', why: 'Your justification could connect the selection criteria more directly to the research question.', revise: 'Review purposive and stratified sampling, then prepare one sentence on why your chosen method fits your study.' }, { topic: 'Evidence and interpretation', why: 'The panel needed a clearer link between a result and the conclusion drawn from it.', revise: 'Practise citing one specific result before explaining what it means and what it cannot prove.' }] }
const SAMPLE_PROJECT = 'This study examines how a campus digital library can improve access to academic materials for final-year students. It uses a descriptive survey design. A questionnaire was administered to 120 students selected from four departments using stratified sampling. Responses were analysed using frequency counts and percentages. Most participants reported that online access reduced the time spent locating course materials, while unstable internet access remained a barrier. The study recommends expanding campus Wi-Fi coverage, training students to use the library portal, and reviewing access each semester. Limitations include a single-campus sample, self-reported responses, and a four-week data collection period.'

function route() { const bits = location.hash.replace(/^#\/?/, '').split('/').filter(Boolean); const page = bits[0] as Page; return { page: ['upload', 'defence', 'report', 'signin'].includes(page) ? page : 'home', id: bits[1] ?? '' } }
function useRoute() { const [value, setValue] = useState(route); useEffect(() => { const update = () => setValue(route()); window.addEventListener('hashchange', update); return () => window.removeEventListener('hashchange', update) }, []); return value }
const go = (to: string) => { location.hash = to }
const localKey = (id: string) => `defence-room:${id}`
const accessKey = (id: string) => `defence-room-access:${id}`
const makeId = () => crypto.randomUUID()
const getLocal = (id: string): Session | null => { try { const value = localStorage.getItem(localKey(id)); return value ? JSON.parse(value) as Session : null } catch { return null } }
const saveLocal = (session: Session) => localStorage.setItem(localKey(session.id), JSON.stringify(session))
function createDemoSession(title: string, department: string, text: string): Session {
  const id = makeId()
  return { id, title, department, status: 'in_progress', round: 1, projectText: text, demo: true, localDemo: true, messages: [{ role: 'assistant', examiner: EXAMINERS[0], round: 1, content: QUESTIONS[0], createdAt: new Date().toISOString() }] }
}
function errorText(error: unknown) { return error instanceof Error ? error.message : 'We could not reach the practice room. Please try again.' }
async function startSession(title: string, department: string, institution: string, projectText: string) {
  if (DEMO_MODE) { const session = { ...createDemoSession(title, department, projectText), institution }; saveLocal(session); return session }
  if (!supabase) throw new Error('Add your Supabase URL and public key in .env.local to start a session.')
  const id = makeId(), token = makeId()
  localStorage.setItem(accessKey(id), token)
  const { data, error } = await supabase.functions.invoke('start-session', { body: { title, department, institution, projectText, sessionId: id, accessToken: token } })
  if (error) throw error
  const session: Session = { id, title, department, institution, status: 'in_progress', round: 1, projectText, demo: Boolean(data.demo), messages: [{ role: 'assistant', examiner: data.question.examiner, round: data.question.round, content: data.question.question, createdAt: new Date().toISOString() }] }
  saveLocal(session); return session
}
async function sendAnswer(session: Session, answer: string, turnId: string) {
  if (session.localDemo) {
    const messages = [...session.messages, { role: 'user' as const, round: session.round, content: answer, createdAt: new Date().toISOString() }]
    const roundMessages = messages.filter(item => item.round === session.round)
    const alreadyPushed = roundMessages.some(item => item.role === 'assistant' && item.content.startsWith('A fair point'))
    const weak = answer.trim().split(/\s+/).length < 16 || /i don't know|not sure/i.test(answer)
    if (weak && !alreadyPushed) messages.push({ role: 'assistant', examiner: EXAMINERS[(session.round - 1) % 3], round: session.round, content: 'A fair point to pause on. What is one specific detail from your report that supports your answer?', createdAt: new Date().toISOString() })
    else if (session.round < 8) messages.push({ role: 'assistant', examiner: EXAMINERS[session.round % 3], round: session.round + 1, content: QUESTIONS[session.round], createdAt: new Date().toISOString() })
    const updated: Session = { ...session, messages, round: weak && !alreadyPushed ? session.round : Math.min(8, session.round + 1) }
    if (session.round === 8 && (!weak || alreadyPushed)) { updated.status = 'complete'; updated.scorecard = SAMPLE_RESULT; updated.messages.push({ role: 'assistant', examiner: EXAMINERS[2], round: 8, content: 'Thank you. The panel has finished reviewing your defence.', createdAt: new Date().toISOString() }) }
    saveLocal(updated); return updated
  }
  const token = localStorage.getItem(accessKey(session.id))
  if (!supabase || !token) throw new Error('This practice session could not be restored. Start a new defence and try again.')
  const { data, error } = await supabase.functions.invoke('submit-answer', { body: { sessionId: session.id, answer, accessToken: token, turnId } })
  if (error) throw error
  const updated: Session = { ...session, messages: [...session.messages, { role: 'user', round: session.round, content: answer, createdAt: new Date().toISOString() }, ...(data.question ? [{ role: 'assistant' as const, examiner: data.question.examiner as Examiner, round: data.question.round, content: data.question.question, createdAt: new Date().toISOString() }] : [])], round: data.question?.round ?? 8, status: data.result ? 'complete' : 'in_progress', scorecard: data.result }
  saveLocal(updated); return updated
}
async function loadSession(id: string) {
  if (DEMO_MODE) return getLocal(id)
  const token = localStorage.getItem(accessKey(id))
  if (!supabase || !token) return getLocal(id)
  const { data, error } = await supabase.functions.invoke('get-session', { body: { sessionId: id, accessToken: token } })
  if (error) throw error
  const session: Session = { id, title: data.session.title, department: data.session.department, institution: data.session.institution ?? '', status: data.session.status, round: data.session.round, messages: data.messages.map((message: Record<string, unknown>) => ({ role: message.role, examiner: message.examiner, round: message.round, content: message.content, createdAt: message.created_at })), scorecard: data.session.scorecard, projectText: data.session.project_text, demo: Boolean(data.demo) }
  saveLocal(session); return session
}

function Brand() { return <a className="brand" href="#/" aria-label="Defence Room home"><span className="brand-mark"><ShieldCheck size={20}/></span><span>defence<span>room</span></span></a> }
function Header({ page }: { page: Page }) { const [open, setOpen] = useState(false), [email, setEmail] = useState<string | null>(null); useEffect(() => { if (!supabase) return; void supabase.auth.getUser().then(({ data }) => setEmail(data.user?.email ?? null)); const { data: { subscription } } = supabase.auth.onAuthStateChange((_event, session) => setEmail(session?.user.email ?? null)); return () => subscription.unsubscribe() }, []); const links: [Page, string, string][] = [['home','Overview','#/'],['upload','Upload project','#/upload'],['defence','Practice room','#/defence'],['report','Readiness report','#/report']]; return <header className="site-header"><div className="nav-wrap"><Brand/>{DEMO_MODE && <span className="demo-mode-pill">DEMO MODE</span>}<nav className={open ? 'nav-links nav-open' : 'nav-links'} aria-label="Main navigation">{links.map(([id,label,href]) => <a key={id} className={page === id ? 'nav-link active' : 'nav-link'} href={href} onClick={() => setOpen(false)}>{label}</a>)}{email ? <><span className="nav-link nav-account">{email}</span><button className="nav-link nav-signout" onClick={() => { void supabase?.auth.signOut(); setOpen(false) }}>Sign out</button></> : <a className={page === 'signin' ? 'nav-link active' : 'nav-link'} href="#/signin" onClick={() => setOpen(false)}>Sign in</a>}</nav><a className="button button-small button-primary header-cta" href="#/upload">Start defence <ArrowRight size={16}/></a><button className="menu-button" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? <X/> : <Menu/>}</button></div></header> }
function Footer() { return <footer className="site-footer"><div className="footer-inner"><Brand/><p>A little more ready for what comes next.</p><span>Built for Campus Build 2026</span></div></footer> }
function Shell({ page, children }: { page: Page; children: ReactNode }) { return <div className="app-shell"><Header page={page}/><main className="page-enter">{children}</main><Footer/></div> }
function Examiner({ index, compact = false }: { index: number; compact?: boolean }) { const items = [{ initials: 'ME', name: 'Methodology Examiner', focus: 'Research design', color: 'examiner-blue' }, { initials: 'EE', name: 'Evidence Examiner', focus: 'Results & evidence', color: 'examiner-violet' }, { initials: 'IE', name: 'Impact Examiner', focus: 'Value & application', color: 'examiner-teal' }]; const item = items[index % 3]; return <div className={`examiner ${compact ? 'compact' : ''}`}><span className={`examiner-avatar ${item.color}`}>{item.initials}</span><span className="examiner-copy"><b>{item.name}</b><small>{item.focus}</small></span><i className="online-dot"/></div> }
function ScoreRing({ score, size = 90 }: { score: number; size?: number }) { return <div className="score-ring" style={{ '--score': `${score}%`, '--ring-size': `${size}px` } as CSSProperties}><div><b>{score}</b><small>/100</small></div></div> }
function RoomPreview() { return <div className="preview-stage"><div className="preview-orbit orbit-a"/><div className="preview-orbit orbit-b"/><div className="preview-window"><div className="window-top"><span className="window-dots"><i/><i/><i/></span><span>DEFENCE ROOM <small>· PREVIEW</small></span><span className="live-pill"><i/> READY</span></div><div className="preview-body"><div className="panel-label"><span className="panel-symbol"><MessageCircle size={17}/></span><span><b>The examination panel</b><small>Three perspectives. One stronger defence.</small></span></div><div className="preview-examiners"><Examiner index={0} compact/><Examiner index={1} compact/><Examiner index={2} compact/></div><div className="question-card"><div className="question-meta"><span><i/> FIRST QUESTION</span><span>01 / 08</span></div><p>What first led you to investigate this particular problem?</p><div className="preview-input"><span>Take a moment. The room is yours.</span><span className="input-send"><ArrowRight size={15}/></span></div></div><div className="preview-safe"><span><LockKeyhole size={13}/> A space to practise, at your pace</span><span><Clock3 size={13}/> No timer</span></div></div></div><div className="float-card float-note"><Sparkles size={16}/><span><b>Questions with context</b><small>Built around your work</small></span></div><div className="float-card float-score"><ScoreRing score={78} size={43}/><span><b>Readiness snapshot</b><small>A clear next step</small></span></div></div> }
function Landing() { return <Shell page="home"><section className="hero content-width"><div className="hero-copy"><div className="eyebrow"><span className="eyebrow-dot"/> THE ROOM BEFORE THE ROOM</div><h1>Walk into your defence <em>prepared.</em></h1><p className="hero-intro">Bring your project, meet a thoughtful three-examiner panel, and leave with a clear picture of what to strengthen.</p><div className="hero-actions"><a className="button button-primary" href="#/upload">Start defence <ArrowRight size={18}/></a><a className="text-link" href="#how-it-works">See how it works <ArrowDown size={15}/></a></div><p className="hero-reassure"><span><ShieldCheck size={16}/></span>A calm place to find your footing before the big day.</p></div><RoomPreview/></section><section className="process-section content-width" id="how-it-works"><div className="section-head"><div><span className="section-kicker">A CLEARER WAY TO PREPARE</span><h2>From project file to <em>ready room.</em></h2></div><p>A little focused practice can make the real conversation feel more familiar.</p></div><div className="steps-grid"><article className="step-card"><span className="step-index">01</span><span className="step-icon"><FileText/></span><h3>Bring your project</h3><p>Share your title, department and PDF so the panel can ask about your work.</p><ArrowRight className="step-arrow" size={17}/></article><article className="step-card"><span className="step-index">02</span><span className="step-icon"><MessageCircle/></span><h3>Meet the panel</h3><p>Answer eight questions from three different examiner perspectives.</p><ArrowRight className="step-arrow" size={17}/></article><article className="step-card"><span className="step-index">03</span><span className="step-icon"><GraduationCap/></span><h3>See what to sharpen</h3><p>Get a readiness scorecard with practical topics to revisit.</p><ArrowRight className="step-arrow" size={17}/></article></div></section><section className="panel-section content-width"><div className="panel-copy"><span className="section-kicker">THREE PERSPECTIVES</span><h2>Meet your <em>examination panel.</em></h2><p>Each examiner listens for a different part of your story. Together, they help you practise the whole defence.</p><a className="text-link" href="#/upload">Bring your project <ArrowRight size={15}/></a></div><div className="panel-card"><Examiner index={0}/><Examiner index={1}/><Examiner index={2}/><p className="panel-card-note"><LockKeyhole size={14}/> Fair questions, grounded in your report.</p></div></section><section className="sample-section content-width"><div className="sample-intro"><span className="section-kicker">A LOOK AT YOUR REPORT</span><h2>Clear feedback.<br/><em>Useful next steps.</em></h2><p>Your score is a starting point for your next round of practice. The report highlights what is already working and where to focus.</p><a className="text-link" href="#/report">Explore the report <ArrowRight size={15}/></a></div><article className="sample-card"><div className="sample-card-head"><div><span className="section-kicker">SAMPLE SCORECARD</span><h3>Defence readiness</h3></div><span className="sample-badge"><Sparkles size={13}/> EXAMPLE</span></div><div className="sample-score-row"><ScoreRing score={78} size={112}/><div><b>Building a strong case</b><p>Your purpose is clear. Strengthen the link between your sample and your conclusions.</p></div></div><div className="sample-bars"><ScoreBar label="Clarity" value={21}/><ScoreBar label="Depth" value={19}/><ScoreBar label="Evidence" value={17}/><ScoreBar label="Confidence" value={21}/></div><p className="sample-legend"><CircleHelp size={13}/> Example result for preview only</p></article></section><section className="last-call content-width"><div className="call-icon"><Sparkles size={20}/></div><div><span className="section-kicker">WHEN YOU’RE READY</span><h2>Make the room feel familiar.</h2><p>Start with your project. Take the questions one at a time.</p></div><a className="button button-primary" href="#/upload">Enter the room <ArrowRight size={17}/></a></section></Shell> }
function ScoreBar({ label, value, animate = false }: { label: string; value: number; animate?: boolean }) { return <div className="score-bar-row"><span>{label}</span><div className="score-bar"><i className={animate ? 'animate-bar' : ''} style={{ width: `${Math.min(100, value * 4)}%` }}/></div><small>{value}<span>/25</span></small></div> }
function StepTrack({ active }: { active: number }) { const steps = ['Your project', 'The panel', 'Your report']; return <div className="step-track">{steps.map((item, i) => <div className={`step ${active === i + 1 ? 'active' : active > i + 1 ? 'complete' : ''}`} key={item}><span>{active > i + 1 ? <Check size={13}/> : `0${i + 1}`}</span>{item}</div>)}</div> }
function UploadPage() {
  const [title, setTitle] = useState(''), [department, setDepartment] = useState(''), [institution, setInstitution] = useState(''), [file, setFile] = useState<File | null>(null), [preview, setPreview] = useState(''), [pagesRead, setPagesRead] = useState(0), [busy, setBusy] = useState(false), [error, setError] = useState(''), [notice, setNotice] = useState('')
  const fileInput = useRef<HTMLInputElement>(null)
  const selectFile = async (selected?: File) => { setError(''); setNotice(''); setPreview(''); setPagesRead(0); if (!selected) return; if (!selected.name.toLowerCase().endsWith('.pdf') || (selected.type && selected.type !== 'application/pdf')) { setError('Please choose a PDF file.'); return } if (selected.size > 10 * 1024 * 1024) { setError('This file is over 10 MB. Choose a smaller PDF to continue.'); return } setFile(selected); try { const bytes = new Uint8Array(await selected.arrayBuffer()); const pdf = await pdfjsLib.getDocument({ data: bytes }).promise; const pages: string[] = []; for (let number = 1; number <= pdf.numPages; number++) { const page = await pdf.getPage(number); const content = await page.getTextContent(); pages.push(content.items.map(item => ('str' in item ? item.str : '')).join(' ')) } const text = pages.join('\n').replace(/\s+/g, ' ').trim(); if (text.length < 100) { setFile(null); setError('We could not find readable text in this PDF. It may be scanned. Try an OCR-enabled PDF or use the sample project.'); return } setPreview(text); setPagesRead(pdf.numPages) } catch { setFile(null); setError('We could not read that PDF. Please try another file or use the sample project.') } }
  const launch = async (text = preview, useSample = false) => { setError(''); setNotice(''); if (!title.trim() || !department.trim()) { setError('Add your project title and department to continue.'); return } if (!text) { setError('Choose a readable PDF, or use the sample project to try the demo.'); return } setBusy(true); try { const session = await startSession(title.trim(), department.trim(), institution.trim(), text.slice(0, 30000)); if (file && !useSample && !DEMO_MODE && supabase) { try { const token = localStorage.getItem(accessKey(session.id)); const { data, error: signedError } = await supabase.functions.invoke('create-upload-url', { body: { sessionId: session.id, accessToken: token, fileName: file.name, fileSize: file.size, mimeType: file.type || 'application/pdf' } }); if (signedError) throw signedError; const { error: uploadError } = await supabase.storage.from('projects').uploadToSignedUrl(data.path, data.token, file); if (uploadError) throw uploadError } catch { setNotice('Your session started, but the PDF could not be stored. The extracted text is saved so you can still practise.') } } go(`#/defence/${session.id}`) } catch (err) { setError(errorText(err)) } finally { setBusy(false) } }
  const sample = async () => { const sampleTitle = 'Campus Digital Library Access for Final-Year Students'; const sampleDepartment = 'Computer Science'; setTitle(sampleTitle); setDepartment(sampleDepartment); setFile(null); setPreview(SAMPLE_PROJECT); setPagesRead(0); setError(''); setNotice('Sample project loaded. Starting your demo session…'); setBusy(true); try { const session = await startSession(sampleTitle, sampleDepartment, institution.trim(), SAMPLE_PROJECT); go(`#/defence/${session.id}`) } catch (err) { setError(errorText(err)) } finally { setBusy(false) } }
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); void launch() }
  return <Shell page="upload"><section className="flow-page content-width"><div className="flow-intro"><StepTrack active={1}/><span className="section-kicker">START WITH YOUR WORK</span><h1>Bring your project<br/><em>into the room.</em></h1><p>A little context helps the panel ask questions that are useful to you.</p><div className="flow-trust"><LockKeyhole size={15}/> Your project stays private to your session.</div></div><form className="project-form" onSubmit={submit}><div className="form-topline"><span className="form-icon"><FileText size={20}/></span><div><h2>Your project details</h2><p>Share the essentials to personalise the practice.</p></div><span className="draft-pill">UP TO 10 MB</span></div><label className="field-label" htmlFor="project-title">Project title <span>Required</span></label><input id="project-title" className="text-input" placeholder="e.g. Improving access to campus health services" value={title} onChange={event => setTitle(event.target.value)} required/><label className="field-label" htmlFor="department">Department or course <span>Required</span></label><input id="department" className="text-input" list="department-options" placeholder="Search or type your course" value={department} onChange={event => setDepartment(event.target.value)} required/><datalist id="department-options">{DEPARTMENTS.map(value => <option key={value} value={value}/>)}</datalist><label className="field-label" htmlFor="institution">Institution <span>Optional</span></label><input id="institution" className="text-input" placeholder="e.g. University of Lagos" value={institution} onChange={event => setInstitution(event.target.value)}/><label className="field-label" htmlFor="project-file">Project PDF <span>PDF only · max 10 MB</span></label><button type="button" className={`drop-zone ${file ? 'has-file' : ''}`} onClick={() => fileInput.current?.click()} onDragOver={event => event.preventDefault()} onDrop={event => { event.preventDefault(); void selectFile(event.dataTransfer.files[0]) }}><span className="upload-icon"><Upload size={20}/></span><span className="upload-copy"><b>{file?.name ?? 'Choose a project PDF'}</b><small>{file ? `${pagesRead} pages read · ${Math.max(1, Math.round(file.size / 1024))} KB` : 'Drop a file here, or browse your device'}</small></span><span className="browse-button">Browse</span><input ref={fileInput} id="project-file" type="file" accept="application/pdf,.pdf" onChange={event => void selectFile(event.target.files?.[0])}/></button>{preview && <div className="pdf-preview"><span className="preview-check"><Check size={15}/></span><span><b>{pagesRead ? `${pagesRead} pages read` : 'Sample project ready'}</b><small>{preview.slice(0, 185)}{preview.length > 185 ? '…' : ''}</small></span></div>}<div className="upload-note"><LockKeyhole size={14}/><span>We read the text in your browser to prepare relevant questions.</span></div>{error && <div className="alert alert-error" role="alert"><CircleHelp size={17}/>{error}</div>}{notice && <div className="alert alert-success" role="status"><Check size={17}/>{notice}</div>}<button type="submit" className="button button-primary form-submit" disabled={busy || !preview}>{busy ? <><span className="spinner"/> Opening your room…</> : <>Continue to the panel <ArrowRight size={17}/></>}</button><div className="form-divider"><span/>OR<span/></div><button type="button" className="sample-button" onClick={() => void sample()} disabled={busy}><Sparkles size={16}/> Try with a sample project <ArrowRight size={15}/></button></form></section></Shell>
}
function DefencePage({ id }: { id: string }) {
  const [session, setSession] = useState<Session | null>(null)
  const [draft, setDraft] = useState('')
  const [loading, setLoading] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [pendingTurnId, setPendingTurnId] = useState('')
  const bottom = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let active = true
    setLoading(true)

    if (!id) {
      setSession(null)
      setLoading(false)
      return
    }

    void loadSession(id)
      .then(value => {
        if (active) setSession(value)
      })
      .catch(err => {
        if (active) setError(errorText(err))
      })
      .finally(() => {
        if (active) setLoading(false)
      })

    return () => {
      active = false
    }
  }, [id])

  useEffect(() => {
    bottom.current?.scrollIntoView({ behavior: 'smooth', block: 'end' })
  }, [session?.messages.length, busy])

  const submitAnswer = async () => {
    if (!session || !draft.trim() || busy) return

    const answer = draft.trim()
    const turnId = pendingTurnId || makeId()
    setPendingTurnId(turnId)
    setBusy(true)
    setError('')

    try {
      setSession(await sendAnswer(session, answer, turnId))
      setDraft('')
      setPendingTurnId('')
    } catch (err) {
      console.error('Answer submission failed', err)
      setError('The panel could not respond just now. Your draft is still here—please try again.')
    } finally {
      setBusy(false)
    }
  }

  const submit = (event: FormEvent) => {
    event.preventDefault()
    void submitAnswer()
  }

  const handleKey = (event: KeyboardEvent<HTMLTextAreaElement>) => {
    if (event.key === 'Enter' && !event.shiftKey) {
      event.preventDefault()
      void submitAnswer()
    }
  }

  const answered = session
    ? new Set(session.messages.filter(message => message.role === 'user').map(message => message.round)).size
    : 0
  const round = session?.round ?? 0

  return (
    <Shell page="defence">
      <section className="practice-page content-width">
        <div className="practice-heading">
          <div>
            <StepTrack active={2} />
            <span className="section-kicker">
              PRACTICE AT YOUR PACE{session?.demo ? ' · DEMO MODE' : ''}
            </span>
            <h1>The room is <em>ready.</em></h1>
            <p>
              Your panel will ask about your project one question at a time.
              Pause, think, and answer in your own words.
            </p>
          </div>
          <div className="question-progress">
            <div className="progress-label">
              <span>SESSION PROGRESS</span>
              <b>Question {session ? Math.min(round, 8) : 0} of 8</b>
            </div>
            <div className="progress-track">
              <i style={{ width: (session ? Math.min(100, answered / 8 * 100) : 0) + '%' }} />
            </div>
            <small>{session ? answered + ' answered' : 'Not started'}</small>
          </div>
        </div>

        <div className="chat-layout">
          <aside className="panel-sidebar">
            <div className="sidebar-title">
              <span className="sidebar-spark"><Sparkles size={16} /></span>
              <div>
                <b>Your panel</b>
                <small>Three perspectives</small>
              </div>
            </div>
            {EXAMINERS.map((_, index) => (
              <Examiner index={index} key={index} />
            ))}
            <div className="sidebar-tip">
              <Sparkles size={15} />
              <p>Take a breath between questions. This is your space to practise.</p>
            </div>
          </aside>

          <section className="chat-panel" aria-label="Defence practice chat">
            <div className="chat-top">
              <div>
                <span className="room-status">
                  <i /> {session?.status === 'complete' ? 'SESSION COMPLETE' : 'ROOM OPEN'}
                </span>
                <h2>{session?.title ?? 'Practice session'}</h2>
              </div>
              <span className="chat-count">{answered} / 8</span>
            </div>

            <div className="chat-messages">
              {loading ? (
                <div className="state-card">
                  <div className="skeleton-stack" aria-hidden="true"><i/><i/><i/></div>
                  <b>Opening your session…</b>
                  <small>Getting the room ready.</small>
                </div>
              ) : !session ? (
                <div className="state-card">
                  <span className="state-icon"><MessageCircle /></span>
                  <b>{error ? 'We couldn’t open this session.' : 'Your room is waiting.'}</b>
                  <small>{error || 'Start with your project details and the panel will meet you here.'}</small>
                  <a className="button button-primary" href="#/upload">
                    Go to upload <ArrowRight size={16} />
                  </a>
                </div>
              ) : session.messages.length === 0 ? (
                <div className="state-card">
                  <span className="state-icon"><MessageCircle /></span>
                  <b>Your practice begins here.</b>
                  <small>The panel is ready when you are.</small>
                </div>
              ) : (
                <>
                  {session.messages.map((message, index) => (
                    <div
                      className={'chat-message ' + (message.role === 'user' ? 'user-message' : 'panel-message')}
                      key={String(message.round) + '-' + index}
                    >
                      <span className={message.role === 'user' ? 'message-avatar student-avatar' : 'message-avatar panel-avatar'}>
                        {message.role === 'user'
                          ? 'YOU'
                          : message.examiner?.split(' ').map(part => part[0]).join('') ?? 'DR'}
                      </span>
                      <div className="message-content">
                        <span className="message-author">
                          {message.role === 'user' ? 'You' : message.examiner ?? 'Defence Room panel'}
                          <small>
                            {message.role === 'user' ? 'Your answer' : 'Question ' + message.round}
                          </small>
                        </span>
                        <p>{message.content}</p>
                      </div>
                    </div>
                  ))}
                  {busy && (
                    <div className="chat-message panel-message typing-message">
                      <span className="message-avatar panel-avatar"><Sparkles size={15} /></span>
                      <div className="typing-bubble" aria-label="Panel is thinking">
                        <i /><i /><i />
                      </div>
                    </div>
                  )}
                  <div ref={bottom} />
                </>
              )}
            </div>

            {error && (
              <div className="alert alert-error chat-error" role="alert">
                <CircleHelp size={16} />
                <span>{error}</span>
                <button type="button" onClick={() => void submitAnswer()}>Retry</button>
              </div>
            )}

            <form className="chat-composer" onSubmit={submit}>
              <textarea
                aria-label="Your answer"
                placeholder={session?.status === 'complete'
                  ? 'This defence is complete.'
                  : 'Type your answer… (Enter to send, Shift + Enter for a new line)'}
                rows={2}
                value={draft}
                onChange={event => setDraft(event.target.value)}
                onKeyDown={handleKey}
                disabled={!session || busy || session.status === 'complete'}
              />
              <button
                type="submit"
                className="send-button"
                disabled={!draft.trim() || busy || !session || session.status === 'complete'}
                aria-label="Send answer"
              >
                {busy ? <span className="spinner spinner-dark" /> : <Send size={17} />}
              </button>
              <p>
                <span><LockKeyhole size={12} /> Take your time. Your draft stays here if you need to retry.</span>
                <span>Enter to send</span>
              </p>
            </form>
          </section>
        </div>

        {session?.status === 'complete' && (
          <div className="complete-banner">
            <BadgeCheck size={19} />
            <span><b>That’s a wrap.</b> Your readiness report is ready to view.</span>
            <a href={'#/report/' + session.id}>
              View your report <ArrowRight size={15} />
            </a>
          </div>
        )}
      </section>
    </Shell>
  )
}function ReportPage({ id }: { id: string }) { const [session, setSession] = useState<Session | null>(null), [loading, setLoading] = useState(true), [error, setError] = useState(''); useEffect(() => { let active = true; if (!id) { setSession(null); setLoading(false); return } void loadSession(id).then(value => { if (active) setSession(value) }).catch(err => { if (active) setError(errorText(err)) }).finally(() => { if (active) setLoading(false) }); return () => { active = false } }, [id]); const scorecard = session?.scorecard; const reportId = useMemo(() => new Date().toLocaleDateString(undefined, { year: 'numeric', month: 'long', day: 'numeric' }), [])
  return <Shell page="report"><section className="report-page content-width"><div className="report-heading"><StepTrack active={3}/><span className="section-kicker">YOUR NEXT STEPS</span><h1>Your readiness,<br/><em>at a glance.</em></h1><p>A clear view of what’s working and what to strengthen before your real defence.</p></div>{loading ? <div className="report-card report-state"><div className="report-skeleton" aria-hidden="true"><i/><i/><i/><i/></div><b>Loading your report…</b><small>Your scorecard will be ready in a moment.</small></div> : error ? <div className="report-card report-state"><span className="state-icon"><CircleHelp/></span><b>We couldn’t load this report.</b><small>{error}</small><a className="button button-primary" href="#/upload">Start a new defence <ArrowRight size={16}/></a></div> : !session || !scorecard ? <div className="report-card report-state"><span className="state-icon"><BookOpen/></span><b>Your scorecard is waiting.</b><small>Complete a practice defence to get a score and personal next steps.</small><a className="button button-primary" href={session ? `#/defence/${session.id}` : '#/upload'}>{session ? 'Continue defence' : 'Start a defence'} <ArrowRight size={16}/></a></div> : <><article className="report-card"><div className="report-card-head"><div><span className="section-kicker">DEFENCE READINESS</span><h2>{session.title}</h2><p>{session.department} <span>·</span> {reportId}</p></div><span className="report-status"><i/> COMPLETE</span></div><div className="score-area"><ScoreRing score={scorecard.score} size={126}/><div className="score-message"><span className="score-emblem"><Sparkles size={18}/></span><div><b>Your practice snapshot</b><p>{scorecard.summary}</p></div></div></div><div className="report-subheading"><h3>Four areas of readiness</h3><small>Each area is out of 25</small></div><div className="score-categories">{([["Clarity", scorecard.scores.clarity], ["Depth", scorecard.scores.depth], ["Evidence", scorecard.scores.evidence], ["Confidence", scorecard.scores.confidence]] as [string, number][]).map(([label, value]) => <ScoreBar key={label} label={label} value={value} animate/>)}</div><div className="report-actions"><a className="button button-primary" href="#/upload"><RefreshCw size={16}/> Retry defence</a><button className="button button-secondary" onClick={() => window.print()}><Printer size={16}/> Download report</button></div></article><section className="weak-topics"><div className="weak-heading"><span className="section-kicker">A GOOD PLACE TO FOCUS</span><h2>Topics to <em>revisit.</em></h2></div>{scorecard.weak_topics.map((topic, index) => <article className="topic-card" key={`${topic.topic}-${index}`}><span className="topic-number">0{index + 1}</span><div><h3>{topic.topic}</h3><p>{topic.why}</p><div className="revise-note"><b>What to revise</b><span>{topic.revise}</span></div><a className="youtube-link" href={`https://www.youtube.com/results?search_query=${encodeURIComponent(topic.topic)}`} target="_blank" rel="noreferrer">Watch on YouTube <ArrowRight size={14}/></a></div></article>)}</section></>}<p className="report-footnote"><LockKeyhole size={14}/> Your report is private to this practice session.</p></section></Shell>
}
function SignInPage() {
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const googleEnabled = import.meta.env.VITE_ENABLE_GOOGLE === 'true'

  const submit = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setError('')
    setNotice('')
    if (!supabase) { setError('Sign in is unavailable until Supabase is connected. You can continue as a guest.'); return }
    setBusy(true)
    try {
      if (mode === 'signup') {
        const { data, error: authError } = await supabase.auth.signUp({ email: email.trim(), password })
        if (authError) throw authError
        if (data.session) go('#/upload')
        else setNotice('Check your email to confirm your account, then sign in here.')
      } else {
        const { error: authError } = await supabase.auth.signInWithPassword({ email: email.trim(), password })
        if (authError) throw authError
        go('#/upload')
      }
    } catch (authError) {
      setError(errorText(authError))
    } finally {
      setBusy(false)
    }
  }

  const googleSignIn = async () => {
    if (!supabase) return
    setError('')
    const { error: authError } = await supabase.auth.signInWithOAuth({ provider: 'google', options: { redirectTo: `${window.location.origin}/#/upload` } })
    if (authError) setError(errorText(authError))
  }

  return <Shell page="signin"><section className="signin-page content-width"><div className="signin-intro"><span className="section-kicker">YOUR PRACTICE, YOUR PACE</span><h1>Welcome to the<br/><em>room.</em></h1><p>Save your practice sessions to your account, or continue as a guest for a quick start.</p></div><form className="project-form signin-form" onSubmit={submit}><div className="form-topline"><span className="form-icon"><ShieldCheck size={20}/></span><div><h2>{mode === 'signin' ? 'Sign in' : 'Create your account'}</h2><p>{mode === 'signin' ? 'Pick up where your preparation left off.' : 'Your practice stays private to you.'}</p></div></div><label className="field-label" htmlFor="signin-email">Email address</label><input id="signin-email" className="text-input" type="email" autoComplete="email" value={email} onChange={event => setEmail(event.target.value)} required/><label className="field-label" htmlFor="signin-password">Password</label><input id="signin-password" className="text-input" type="password" autoComplete={mode === 'signin' ? 'current-password' : 'new-password'} minLength={8} value={password} onChange={event => setPassword(event.target.value)} required/>{error && <div className="alert alert-error" role="alert"><CircleHelp size={17}/>{error}</div>}{notice && <div className="alert alert-success" role="status"><Check size={17}/>{notice}</div>}<button className="button button-primary form-submit" type="submit" disabled={busy}>{busy ? <><span className="spinner"/> Please wait…</> : mode === 'signin' ? 'Sign in' : 'Create account'}</button><button className="text-link signin-toggle" type="button" onClick={() => { setMode(mode === 'signin' ? 'signup' : 'signin'); setError(''); setNotice('') }}>{mode === 'signin' ? 'New here? Create an account' : 'Already have an account? Sign in'}</button>{googleEnabled && <button className="button button-secondary google-button" type="button" onClick={() => void googleSignIn()}>Continue with Google</button>}<div className="form-divider"><span/>OR<span/></div><a className="button button-secondary guest-button" href="#/upload">Continue as guest <ArrowRight size={16}/></a></form></section></Shell>
}

function App() { const { page, id } = useRoute(); useEffect(() => { const title = page === 'home' ? 'Defence Room' : page === 'signin' ? 'Sign in · Defence Room' : `${page[0].toUpperCase()}${page.slice(1)} · Defence Room`; document.title = `${title} — practise with purpose`; document.documentElement.dataset.supabase = isSupabaseConfigured ? 'connected' : 'not-configured'; document.documentElement.dataset.demo = DEMO_MODE ? 'true' : 'false' }, [page]); if (page === 'upload') return <UploadPage/>; if (page === 'defence') return <DefencePage key={id} id={id}/>; if (page === 'report') return <ReportPage key={id} id={id}/>; if (page === 'signin') return <SignInPage/>; return <Landing/> }
export default App

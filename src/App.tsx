import { useEffect, useState, type FormEvent, type ReactNode } from 'react'
import { isSupabaseConfigured } from './supabaseClient'

type Page = 'home' | 'upload' | 'defence' | 'report'

const pageForHash = (): Page => {
  const page = window.location.hash.replace('#/', '').split('/')[0]
  return page === 'upload' || page === 'defence' || page === 'report' ? page : 'home'
}

function usePage() {
  const [page, setPage] = useState<Page>(pageForHash)
  useEffect(() => {
    const update = () => setPage(pageForHash())
    window.addEventListener('hashchange', update)
    return () => window.removeEventListener('hashchange', update)
  }, [])
  return page
}

function Icon({ name, size = 20 }: { name: string; size?: number }) {
  const common = { width: size, height: size, viewBox: '0 0 24 24', fill: 'none', stroke: 'currentColor', strokeWidth: 1.8, strokeLinecap: 'round' as const, strokeLinejoin: 'round' as const, 'aria-hidden': true as const }
  const paths: Record<string, ReactNode> = {
    arrow: <><path d="M5 12h14"/><path d="m13 6 6 6-6 6"/></>,
    shield: <><path d="M12 3 20 6v5c0 5-3.4 8.2-8 10-4.6-1.8-8-5-8-10V6l8-3Z"/><path d="m9 12 2 2 4-4"/></>,
    file: <><path d="M13 3H6a2 2 0 0 0-2 2v14a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V10Z"/><path d="M13 3v7h7M8 15h8M8 18h5"/></>,
    message: <><path d="M21 11.5a8.4 8.4 0 0 1-.9 3.8 8.5 8.5 0 0 1-7.6 4.7 8.4 8.4 0 0 1-3.8-.9L3 21l1.9-5.7a8.4 8.4 0 0 1-.9-3.8 8.5 8.5 0 0 1 4.7-7.6 8.4 8.4 0 0 1 3.8-.9h.5a8.5 8.5 0 0 1 8 8v.5Z"/></>,
    chart: <><path d="M4 19V5"/><path d="M4 19h16"/><path d="m7 15 3-4 3 2 5-7"/></>,
    spark: <><path d="m12 3 1.9 5.8L20 11l-6.1 2.2L12 19l-1.9-5.8L4 11l6.1-2.2L12 3Z"/><path d="m19 14 1 2.5 2.5 1-2.5 1L19 21l-1-2.5-2.5-1 2.5-1 1-2.5Z"/></>,
    check: <><path d="m5 12 4 4L19 6"/></>,
    upload: <><path d="M12 16V4"/><path d="m7 9 5-5 5 5"/><path d="M20 16v3a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2v-3"/></>,
    lock: <><rect x="4" y="10" width="16" height="11" rx="2"/><path d="M8 10V7a4 4 0 0 1 8 0v3"/><path d="M12 14v3"/></>,
    clock: <><circle cx="12" cy="12" r="9"/><path d="M12 7v5l3 2"/></>,
    menu: <><path d="M4 7h16M4 12h16M4 17h16"/></>,
    close: <><path d="m18 6-12 12M6 6l12 12"/></>,
    down: <><path d="m6 9 6 6 6-6"/></>,
  }
  return <svg {...common}>{paths[name] ?? paths.spark}</svg>
}

function Brand() {
  return <a className="brand" href="#/" aria-label="Defence Room home"><span className="brand-mark"><Icon name="shield" size={19}/></span><span>defence<span className="brand-light">room</span></span></a>
}

function Header({ page }: { page: Page }) {
  const [open, setOpen] = useState(false)
  const links: [Page, string, string][] = [['home', 'Overview', '#/'], ['upload', 'Upload project', '#/upload'], ['defence', 'Practice room', '#/defence'], ['report', 'Readiness report', '#/report']]
  return <header className="site-header"><div className="nav-wrap"><Brand/><nav className={open ? 'nav-links nav-open' : 'nav-links'} aria-label="Main navigation">{links.map(([id, label, href]) => <a key={id} className={page === id ? 'nav-link active' : 'nav-link'} href={href} onClick={() => setOpen(false)}>{label}</a>)}</nav><a className="button button-small header-cta" href="#/upload">Start a defence <Icon name="arrow" size={16}/></a><button className="menu-button" aria-label={open ? 'Close menu' : 'Open menu'} aria-expanded={open} onClick={() => setOpen(!open)}><Icon name={open ? 'close' : 'menu'}/></button></div></header>
}

function Footer() {
  return <footer className="site-footer"><div className="footer-inner"><Brand/><p>Made for the moment before the big moment.</p><span>Built for Campus Build 2026</span></div></footer>
}

function PageShell({ page, children }: { page: Page; children: ReactNode }) {
  return <div className="app-shell"><Header page={page}/><main>{children}</main><Footer/></div>
}

function Examiner({ initials, tone, name, role }: { initials: string; tone: string; name: string; role: string }) {
  return <div className="examiner"><span className={`examiner-avatar ${tone}`}>{initials}</span><span><b>{name}</b><small>{role}</small></span><span className="online-dot"/></div>
}

function RoomPreview() {
  return <div className="preview-stage" aria-label="Illustration of the Defence Room practice panel">
    <div className="orbit orbit-one"/><div className="orbit orbit-two"/><div className="preview-glow"/>
    <div className="room-window">
      <div className="window-top"><div className="window-dots"><i/><i/><i/></div><span>YOUR PRACTICE ROOM</span><span className="live-pill"><i/> READY</span></div>
      <div className="room-title"><span className="room-icon"><Icon name="message" size={17}/></span><div><b>The examination panel</b><small>Three perspectives. One stronger defence.</small></div></div>
      <div className="examiner-list"><Examiner initials="AO" tone="avatar-blue" name="Dr. Okafor" role="Research methods"/><Examiner initials="NM" tone="avatar-violet" name="Prof. Mensah" role="Subject specialist"/><Examiner initials="SA" tone="avatar-mint" name="Dr. Adeyemi" role="External examiner"/></div>
      <div className="question-preview"><div className="question-head"><span><span className="tiny-dot"/> FIRST QUESTION</span><span>01 / 08</span></div><p>What first led you to investigate this particular problem?</p><div className="answer-hint"><span className="waveform"><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/><i/></span><span>Take a moment. The room is yours.</span><span className="hint-arrow"><Icon name="arrow" size={15}/></span></div></div>
      <div className="preview-foot"><span><Icon name="lock" size={13}/> A space to practise, at your pace</span><span className="timer"><Icon name="clock" size={13}/> No timer</span></div>
    </div>
    <div className="floating-note note-one"><span className="note-icon"><Icon name="spark" size={15}/></span><span><b>Thoughtful questions</b><small>Built around your work</small></span></div>
    <div className="floating-note note-two"><span className="score-mini">8</span><span><b>Questions</b><small>One at a time</small></span></div>
  </div>
}

function HomePage() {
  return <PageShell page="home"><section className="hero content-width"><div className="hero-copy"><div className="hero-tag"><span className="tag-dot"/> THE ROOM BEFORE THE ROOM</div><h1>Walk into your defence <span>prepared.</span></h1><p className="hero-intro">Your project deserves a confident defence. Bring your work, meet a three-examiner AI panel, and leave knowing what to strengthen.</p><div className="hero-actions"><a className="button button-primary" href="#/upload">Start defence <Icon name="arrow" size={18}/></a><a className="text-link" href="#how-it-works">See how it works <Icon name="down" size={16}/></a></div><div className="hero-assurance"><span className="assurance-icon"><Icon name="shield" size={15}/></span><span>A practice space built to help you find your footing.</span></div></div><RoomPreview/></section><section className="process-section content-width" id="how-it-works"><div className="section-head"><div><span className="section-kicker">A CLEARER WAY TO PREPARE</span><h2>From project file to <span>ready room.</span></h2></div><p>Three simple steps help you make the most of your practice time.</p></div><div className="process-grid"><article className="process-item"><span className="process-icon"><Icon name="file"/></span><div><h3>Bring your project</h3><p>Start with your title, department, and project document.</p></div><span className="process-arrow"><Icon name="arrow" size={17}/></span></article><article className="process-item"><span className="process-icon"><Icon name="message"/></span><div><h3>Meet the panel</h3><p>Work through eight questions from three examiner perspectives.</p></div><span className="process-arrow"><Icon name="arrow" size={17}/></span></article><article className="process-item"><span className="process-icon"><Icon name="chart"/></span><div><h3>See what to sharpen</h3><p>Review a readiness scorecard and choose what to practise next.</p></div><span className="process-arrow"><Icon name="arrow" size={17}/></span></article></div></section><section className="last-call content-width"><div className="last-call-mark"><Icon name="spark" size={20}/></div><div><h2>Practice makes the room feel familiar.</h2><p>Start when you're ready. Your real defence can wait.</p></div><a className="button button-primary" href="#/upload">Enter the room <Icon name="arrow" size={17}/></a></section></PageShell>
}

function StepTrack({ active }: { active: number }) {
  const steps = ['Your project', 'The panel', 'Your report']
  return <div className="step-track">{steps.map((step, i) => <div className={i + 1 === active ? 'step active' : i + 1 < active ? 'step complete' : 'step'} key={step}><span>{i + 1 < active ? <Icon name="check" size={13}/> : `0${i + 1}`}</span>{step}</div>)}</div>
}

function UploadPage() {
  const [fileName, setFileName] = useState('')
  const [title, setTitle] = useState('')
  const [department, setDepartment] = useState('')
  const submit = (event: FormEvent<HTMLFormElement>) => { event.preventDefault(); window.location.hash = '#/defence' }
  return <PageShell page="upload"><section className="flow-page content-width"><div className="flow-heading"><StepTrack active={1}/><h1>Bring your project<br/><span>into the room.</span></h1><p>A little context helps the panel ask the right questions. Your project deserves the spotlight.</p></div><form className="project-form" onSubmit={submit}><div className="form-topline"><span className="form-icon"><Icon name="file"/></span><div><h2>Your project details</h2><p>Start with the essentials. You can refine them later.</p></div><span className="draft-pill">PRACTICE SETUP</span></div><label className="field-label" htmlFor="project-title">Project title <span>Required</span></label><input id="project-title" className="text-input" placeholder="e.g. Improving water access in rural communities" value={title} onChange={e => setTitle(e.target.value)} required/><label className="field-label" htmlFor="department">Department <span>Required</span></label><div className="select-wrap"><select id="department" className="text-input" value={department} onChange={e => setDepartment(e.target.value)} required><option value="" disabled>Select your department</option><option>Agriculture</option><option>Arts and Humanities</option><option>Business and Management</option><option>Computer Science and IT</option><option>Education</option><option>Engineering</option><option>Health Sciences</option><option>Law</option><option>Natural Sciences</option><option>Social Sciences</option><option>Other</option></select><span className="select-chevron"><Icon name="down" size={16}/></span></div><label className="field-label" htmlFor="project-file">Project document <span>PDF · optional for preview</span></label><label className="drop-zone" htmlFor="project-file"><span className="upload-icon"><Icon name="upload" size={21}/></span><span><b>{fileName || 'Choose a project PDF'}</b><small>{fileName ? 'Selected for this preview only' : 'Drop your PDF here or browse files'}</small></span><span className="browse-button">Browse</span><input id="project-file" type="file" accept="application/pdf,.pdf" onChange={e => setFileName(e.target.files?.[0]?.name ?? '')}/></label><p className="privacy-note"><Icon name="lock" size={14}/> Upload is a preview right now. Your file stays on this device and is not sent anywhere.</p><button className="button button-primary form-submit" type="submit">Continue to the panel <Icon name="arrow" size={17}/></button><p className="prototype-note">This preview does not upload or save your details yet.</p></form></section></PageShell>
}

function DefencePage() {
  const [draft, setDraft] = useState('')
  return <PageShell page="defence"><section className="practice-page content-width"><div className="practice-heading"><div><StepTrack active={2}/><h1>The room is <span>ready.</span></h1><p>Your panel will ask one question at a time, giving you space to think before you answer.</p></div><div className="question-progress"><div className="progress-label"><span>SESSION PROGRESS</span><b>Question 0 of 8</b></div><div className="progress-track"><span/></div><small>Not started</small></div></div><div className="chat-layout"><aside className="panel-sidebar"><div className="sidebar-title"><span className="sidebar-spark"><Icon name="spark" size={16}/></span><div><b>Your panel</b><small>Three perspectives</small></div></div><Examiner initials="AO" tone="avatar-blue" name="Dr. Okafor" role="Research methods"/><Examiner initials="NM" tone="avatar-violet" name="Prof. Mensah" role="Subject specialist"/><Examiner initials="SA" tone="avatar-mint" name="Dr. Adeyemi" role="External examiner"/><div className="sidebar-tip"><Icon name="spark" size={15}/><p>Take a breath between questions. This is your space to practise.</p></div></aside><section className="chat-panel" aria-label="Defence practice chat"><div className="chat-top"><div><span className="room-status"><i/> ROOM OPEN</span><h2>Practice session</h2></div><span className="chat-count">0 / 8</span></div><div className="chat-messages"><div className="chat-welcome"><span className="welcome-emblem"><Icon name="message" size={23}/></span><h3>Welcome to the room.</h3><p>When you begin, the panel will introduce itself and ask its first question. Take it one answer at a time.</p><span className="welcome-rule"/></div><div className="chat-placeholder"><span className="placeholder-avatar">DR</span><div><span className="placeholder-name">The panel <small>will appear here</small></span><p>Questions and your responses will build into your practice session.</p></div></div></div><div className="chat-composer"><textarea aria-label="Your answer" placeholder="Your answer will go here..." rows={1} value={draft} onChange={e => setDraft(e.target.value)} disabled/><button type="button" className="send-button" disabled aria-label="Send answer"><Icon name="arrow" size={17}/></button><p>Panel responses will be available in a future update.</p></div></section></div></section></PageShell>
}

function ReportPage() {
  return <PageShell page="report"><section className="report-page content-width"><div className="report-heading"><StepTrack active={3}/><span className="report-icon"><Icon name="chart" size={22}/></span><h1>Your readiness,<br/><span>at a glance.</span></h1><p>After your practice session, your scorecard will help you see where you're standing and what to sharpen.</p></div><div className="report-card"><div className="report-card-head"><div><span className="report-card-label">DEFENCE READINESS</span><h2>Your scorecard</h2></div><span className="report-status"><span/> AWAITING FIRST SESSION</span></div><div className="score-area"><div className="score-number">—<small> / 100</small></div><div className="score-message"><span className="score-emblem"><Icon name="spark" size={18}/></span><div><b>Your readiness score will appear here.</b><p>Complete a practice defence to get a personal scorecard with clear next steps.</p></div></div></div><div className="score-categories"><div><span>Research clarity</span><i/><small>—</small></div><div><span>Depth of understanding</span><i/><small>—</small></div><div><span>Method and evidence</span><i/><small>—</small></div><div><span>Answer confidence</span><i/><small>—</small></div></div><a className="button button-primary retry-button" href="#/defence">Retry defence <Icon name="arrow" size={17}/></a></div><p className="report-footnote"><Icon name="lock" size={14}/> Your scorecard is private to your practice session.</p></section></PageShell>
}

function App() {
  const page = usePage()
  useEffect(() => { document.title = `${page === 'home' ? 'Defence Room' : `${page[0].toUpperCase()}${page.slice(1)} · Defence Room`} — practise with purpose` }, [page])
  useEffect(() => { document.documentElement.dataset.supabase = isSupabaseConfigured ? 'connected' : 'not-configured' }, [])
  if (page === 'upload') return <UploadPage/>
  if (page === 'defence') return <DefencePage/>
  if (page === 'report') return <ReportPage/>
  return <HomePage/>
}

export default App

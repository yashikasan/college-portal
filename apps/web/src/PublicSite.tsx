import './public.css';

export function PublicSite() {
  return <main className="public-site">
    <header className="public-header">
      <a className="public-brand" href="#home"><span className="public-mark">A</span><span>Aster Institute<br/><small>of Technology</small></span></a>
      <nav aria-label="Main navigation"><a href="#about">About</a><a href="#program">Academics</a><a href="#admissions">Admissions</a><a href="/portal">Campus portal</a></nav>
    </header>
    <section className="public-hero" id="home">
      <p className="public-kicker">ASTER INSTITUTE OF TECHNOLOGY</p>
      <h1>Ideas become<br/><em>possibility.</em></h1>
      <p>Explore computing, build with purpose, and find your place in a community of learners.</p>
      <div className="public-actions"><a className="public-primary" href="#program">Explore the program <span>↗</span></a><a href="/portal">Sign in to CampusCore →</a></div>
    </section>
    <section className="public-section public-about" id="about"><div><p className="public-kicker">ABOUT ASTER</p><h2>Curiosity belongs here.</h2></div><p>Aster Institute of Technology is a fictional institution created for the CampusCore project. Its academic community brings students and teachers together around computer science and engineering.</p></section>
    <section className="public-section public-program" id="program"><p className="public-kicker">ACADEMICS</p><h2>Computer Science &amp; Engineering</h2><p>A four-year BTech program organized across eight semesters, with configurable divisions and a foundation in computing.</p><div className="public-facts"><div><strong>04</strong><span>Years</span></div><div><strong>08</strong><span>Semesters</span></div><div><strong>CSE</strong><span>Department</span></div></div></section>
    <section className="public-section public-admissions" id="admissions"><div><p className="public-kicker">JOIN THE COMMUNITY</p><h2>Start your journey at Aster.</h2><p>Student and faculty portal accounts are issued by the institute’s management team.</p></div><a className="public-primary" href="/portal">Open campus portal <span>↗</span></a></section>
    <footer><span>© Aster Institute of Technology</span><span>A fictional institution · CampusCore project</span></footer>
  </main>;
}

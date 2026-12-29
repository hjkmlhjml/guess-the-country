export default function App() {
  return (
    <main className="page">
      <div className="content">
        <h1 className="title">Guess the Country</h1>
        <p className="lead">
          A daily country trivia game is coming: name a country that fits each
          clue, score by rarity, and build a streak.
        </p>
        <div className="action-group">
          <button
            type="button"
            className="primary-button"
            disabled
            aria-describedby="play-status-note"
          >
            Play today
          </button>
          <p id="play-status-note" className="status-note">
            The clue bank is being built.
          </p>
        </div>
      </div>
    </main>
  )
}

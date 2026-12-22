import { GameCanvas } from './scene/GameCanvas'

function App() {
  return (
    <div className="game-root">
      <GameCanvas />
      <header className="title-card">
        <h1>Mochi's World</h1>
        <p>A tiny world full of big surprises</p>
      </header>
    </div>
  )
}

export default App

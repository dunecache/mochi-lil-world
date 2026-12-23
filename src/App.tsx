import { useState } from "react";
import type { AccessoryId } from "./game/progression";
import { GameCanvas } from "./scene/GameCanvas";
import type { MochiExpression } from "./scene/Mochi";
import { MochiPreview } from "./ui/MochiPreview";

function App() {
  const [expression, setExpression] = useState<MochiExpression>("neutral");
  const [reactionKey, setReactionKey] = useState(0);
  const [accessory, setAccessory] = useState<AccessoryId | null>(null);

  const pickExpression = (next: MochiExpression) => {
    setExpression(next);
    setReactionKey((key) => key + 1);
  };

  return (
    <div className="game-root">
      <GameCanvas
        expression={expression}
        reactionKey={reactionKey}
        accessory={accessory}
      />
      <header className="title-card">
        <h1>Mochi's World</h1>
        <p>A tiny world full of big surprises</p>
      </header>
      {import.meta.env.DEV && (
        <MochiPreview
          expression={expression}
          accessory={accessory}
          onExpression={pickExpression}
          onAccessory={setAccessory}
        />
      )}
    </div>
  );
}

export default App;

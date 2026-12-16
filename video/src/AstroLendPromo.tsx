import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { CaptionBar } from "./components/CaptionBar";
import { ChromeHUD } from "./components/ChromeHUD";
import { LuminousBackdrop } from "./components/LuminousBackdrop";
import { COLORS } from "./design";
import { Scene1Intro } from "./scenes/Scene1Intro";
import { Scene2ProblemScale } from "./scenes/Scene2ProblemScale";
import { Scene3HighlightVault } from "./scenes/Scene3HighlightVault";
import { Scene4HighlightLoop } from "./scenes/Scene4HighlightLoop";
import { Scene5HighlightAstroLock } from "./scenes/Scene5HighlightAstroLock";
import { Scene6HighlightPorOps } from "./scenes/Scene6HighlightPorOps";
import { Scene7DevGuide } from "./scenes/Scene7DevGuide";
import { Scene8RoadmapOutro } from "./scenes/Scene8RoadmapOutro";
import { SCENES, TOTAL_FRAMES } from "./timeline.generated";

const SCENE_COMPONENTS: Record<string, React.FC> = {
  intro: Scene1Intro,
  "problem-scale": Scene2ProblemScale,
  "highlight-3layer-vault": Scene3HighlightVault,
  "highlight-flash-loop": Scene4HighlightLoop,
  "highlight-self-repay-lp": Scene5HighlightAstroLock,
  "highlight-por-ops": Scene6HighlightPorOps,
  "dev-guide": Scene7DevGuide,
  "roadmap-outro": Scene8RoadmapOutro,
};

export const AstroLendPromo: React.FC = () => {
  const frame = useCurrentFrame();

  let currentAct = 1;
  for (const s of SCENES) {
    if (frame >= s.startFrame && frame < s.endFrame) {
      currentAct = s.act;
      break;
    }
  }
  if (frame >= TOTAL_FRAMES) currentAct = 4;

  return (
    <AbsoluteFill style={{ backgroundColor: COLORS.bgCanvas, overflow: "hidden" }}>
      <LuminousBackdrop act={currentAct} />

      {SCENES.map((s) => {
        const Comp = SCENE_COMPONENTS[s.id];
        if (!Comp) return null;
        return (
          <Sequence key={s.id} from={s.renderFrom} durationInFrames={s.renderDuration}>
            <Comp />
          </Sequence>
        );
      })}

      <ChromeHUD />
      <CaptionBar />

      <Audio src={staticFile("audio/master_mix.wav")} />
    </AbsoluteFill>
  );
};

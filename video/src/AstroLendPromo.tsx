import React from "react";
import { AbsoluteFill, Audio, Sequence, staticFile, useCurrentFrame } from "remotion";
import { CaptionBar } from "./components/CaptionBar";
import { ChromeHUD } from "./components/ChromeHUD";
import { LuminousBackdrop } from "./components/LuminousBackdrop";
import { COLORS } from "./design";
import { Scene1Intro } from "./scenes/Scene1Intro";
import { Scene2ProblemScale } from "./scenes/Scene2ProblemScale";
import { Scene3HighlightStorageVault } from "./scenes/Scene3HighlightStorageVault";
import { Scene4HighlightTtlSweeper } from "./scenes/Scene4HighlightTtlSweeper";
import { Scene5HighlightStgnotLending } from "./scenes/Scene5HighlightStgnotLending";
import { Scene6HighlightRouterPor } from "./scenes/Scene6HighlightRouterPor";
import { Scene7DevGuide } from "./scenes/Scene7DevGuide";
import { Scene8RoadmapOutro } from "./scenes/Scene8RoadmapOutro";
import { SCENES, TOTAL_FRAMES } from "./timeline.generated";

const SCENE_COMPONENTS: Record<string, React.FC> = {
  intro: Scene1Intro,
  "problem-scale": Scene2ProblemScale,
  "highlight-storage-vault": Scene3HighlightStorageVault,
  "highlight-ttl-sweeper": Scene4HighlightTtlSweeper,
  "highlight-stgnot-lending": Scene5HighlightStgnotLending,
  "highlight-router-por": Scene6HighlightRouterPor,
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

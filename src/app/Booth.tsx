import { Crate } from '../components/Crate/Crate';
import { LessonDock } from '../components/LessonOverlay/LessonDock';
import { PhaseMeter } from '../components/Turntable/PhaseMeter';
import { Turntable } from '../components/Turntable/Turntable';
import { useAcademy, useEffectiveAssist } from '../stores/academyStore';
import { useSettings } from '../stores/settingsStore';
import { SessionAnalysis } from './SessionAnalysis';

export function Booth() {
  const lesson = useAcademy((s) => s.lesson);
  const analyse = useSettings((s) => s.analyseSessions);
  const assist = useEffectiveAssist(useSettings((s) => s.assist));
  return (
    <>
      <div className="booth">
        <Turntable id="A" />
        <Turntable id="B" />
        {assist.phaseMeter && <PhaseMeter />}
      </div>
      {lesson ? <LessonDock /> : (
        <>
          {analyse && <SessionAnalysis />}
          <Crate />
        </>
      )}
    </>
  );
}

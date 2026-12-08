import React from 'react';

import BagWindow from './BagWindow';
import CharacterWindow from './CharacterWindow';
import DisplayLog from './DisplayLog';
import HelpOverlay from './HelpOverlay';
import Hud from './Hud';
import JobPanel from './JobPanel';
import MenuButtons from './MenuButtons';
import SkillWindow from './SkillWindow';
import { Tooltip } from './ui/ItemSlot';

export const App = () => (
    <>
        <DisplayLog />
        <HelpOverlay />
        <Hud />
        <JobPanel />
        <MenuButtons />
        <BagWindow />
        <CharacterWindow />
        <SkillWindow />
        <Tooltip />
    </>
);

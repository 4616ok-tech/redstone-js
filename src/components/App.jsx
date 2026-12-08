import React from 'react';

import BagWindow from './BagWindow';
import CharacterWindow from './CharacterWindow';
import DisplayLog from './DisplayLog';
import HelpOverlay from './HelpOverlay';
import Hud from './Hud';
import JobPanel from './JobPanel';
import MenuButtons from './MenuButtons';
import NpcWindow from './NpcWindow';
import QuestTracker from './QuestTracker';
import SettingsWindow from './SettingsWindow';
import ShopWindow from './ShopWindow';
import StorageWindow from './StorageWindow';
import SkillWindow from './SkillWindow';
import { Tooltip } from './ui/ItemSlot';

export const App = () => (
    <>
        <DisplayLog />
        <HelpOverlay />
        <Hud />
        <JobPanel />
        <QuestTracker />
        <MenuButtons />
        <NpcWindow />
        <ShopWindow />
        <StorageWindow />
        <SettingsWindow />
        <BagWindow />
        <CharacterWindow />
        <SkillWindow />
        <Tooltip />
    </>
);

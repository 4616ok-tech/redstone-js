import React from 'react';

import BagWindow from './BagWindow';
import DisplayLog from './DisplayLog';
import HelpOverlay from './HelpOverlay';
import Hud from './Hud';
import JobPanel from './JobPanel';
import MenuButtons from './MenuButtons';
import { Tooltip } from './ui/ItemSlot';

export const App = () => (
    <>
        <DisplayLog />
        <HelpOverlay />
        <Hud />
        <JobPanel />
        <MenuButtons />
        <BagWindow />
        <Tooltip />
    </>
);

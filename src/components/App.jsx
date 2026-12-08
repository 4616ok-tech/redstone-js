import React from 'react';

import DisplayLog from './DisplayLog';
import HelpOverlay from './HelpOverlay';
import Hud from './Hud';
import JobPanel from './JobPanel';

export const App = () => (
    <>
        <DisplayLog />
        <HelpOverlay />
        <Hud />
        <JobPanel />
    </>
);

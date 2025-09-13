import {Video} from "./video";
import Tab = chrome.tabs.Tab;

export interface ExtState {
    loadingState: LoadingState;
    videos: Video[];
    currentTab: Tab;
    error?: string;
}

interface LoadingState {
    inProgress: boolean;
}

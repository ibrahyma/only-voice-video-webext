import {/*Cookie,*/ ExtensionMessage, ExtensionResponse} from "./types/video";
import {Runtime} from "webextension-polyfill";
import {ExtState} from "./types/state";

class VideoManager {
    public readonly BACKEND_PROTOCOL = "http";
    public readonly BACKEND_BASEDOMAIN = "127.0.0.1:55942";
    private state!: ExtState;

    constructor() {
        this.initState();
        this.setupEventListeners();
    }

    private async initState() {
        await this.setState({
            loadingState: {inProgress: false},
            videos: [],
            currentTab: (await browser.tabs.query({active: true, lastFocusedWindow: true}))[0]
        });
    }

    private setupEventListeners() {
        browser.tabs.onRemoved.addListener(tabId => {
            console.log(`Onglet ${tabId} fermé, suppression du cache`);

        });

        browser.tabs.onUpdated.addListener((_, changeInfo, tab) => {
            if (changeInfo.url) {
                this.state.currentTab = tab;
            }
        });

        browser.tabs.onActivated.addListener(async activeInfo => {
            this.state.currentTab = await browser.tabs.get(activeInfo.tabId);
        });

        browser.runtime.onMessage.addListener((request, sender, sendResponse) => {
            const message = request as ExtensionMessage;
            (async () => await this.handleExtensionMessage(message, sender, sendResponse))();
            return true;
        });
    }

    private async handleExtensionMessage(
        request: ExtensionMessage,
        _: Runtime.MessageSender,
        sendResponse: (response?: ExtensionResponse) => void
    ) {
        try {

            if (request.destination !== 'background') {
                return;
            }

            switch (request.action) {
                case "getVideos":
                    if (!request.url)
                        throw new Error("URL manquante");

                    // if (!request.cookies)
                    //     throw new Error("Cookies manquants");

                    await this.getVideosAPI(/*request.cookies, */sendResponse);
                    break;

                case "setState":
                    // this.state = {...this.state, ...request.stateParamsToSet};
                    await this.setState({...this.state, ...request.stateParamsToSet});
                    break;

                default:
                    throw new Error("Action inconnue");
            }
        } catch (error: any) {
            console.error("Erreur de transfert des données");
            this.state.error = error.message;
        } finally {
            sendResponse({success: !this.state.error, upToDateState: this.state});
        }
    }

    private async getVideosAPI(
        // cookies: Cookie[],
        sendResponse: (response?: ExtensionResponse) => void
    ) {
        await this.setState({
            ...this.state,
            loadingState: {
                ...this.state.loadingState,
                inProgress: true
            },
            videos: []
        });

        const currentUrl = this.state.currentTab.url as string;

        try {
            const response = await fetch(`${this.BACKEND_PROTOCOL}://${this.BACKEND_BASEDOMAIN}/convert?url=${encodeURIComponent(currentUrl)}`, {
                method: "POST",
                headers: {
                    "Content-Type": "application/json",
                },
                // body: JSON.stringify(cookies)
            });

            if (response.status === 404) {
                throw new Error("Aucune vidéo trouvée.");
            }

            const jsonResponse = await response.json();

            if (!response.ok) {
                throw new Error(`Erreur HTTP: ${response.status}`);
            }

            this.state.videos = jsonResponse.videos;

            if (jsonResponse.error) {
                throw new Error(jsonResponse.error);
            }
        }
        catch (error: any) {
            if (error.message.includes("NetworkError"))
                this.state.error = "Le serveur est déconnecté.";
            else
                this.state.error = error.message;
        }
        finally {
            await this.setState({
                ...this.state,
                loadingState: {
                    ...this.state.loadingState,
                    inProgress: false
                }
            });
        }
    }

    private async setState(newState: ExtState) {
        this.state = { ...newState };
        await browser.storage.local.set({ state: this.state });
    }
}

new VideoManager();

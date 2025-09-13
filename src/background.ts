import {/*Cookie,*/ ExtensionMessage, ExtensionResponse} from "./types/video";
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
        const stored = await chrome.storage.local.get("state");
        const tabs = await chrome.tabs.query({active: true, lastFocusedWindow: true});
        const currentState = stored.state as ExtState || {
            loadingState: {inProgress: false},
            videos: [],
            currentTab: tabs[0]

        };
        await this.setState(currentState);
    }

    private setupEventListeners() {
        chrome.tabs.onRemoved.addListener(tabId => {
            console.log(`Onglet ${tabId} fermé, suppression du cache`);
        });

        chrome.tabs.onUpdated.addListener(async (_, changeInfo, tab) => {
            if (changeInfo.url) {
                await this.setState({ ...this.state, currentTab: tab });
            }
        });

        chrome.tabs.onActivated.addListener(async activeInfo => {
            const tab = await chrome.tabs.get(activeInfo.tabId);
            await this.setState({ ...this.state, currentTab: tab });
        });

        chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
            const message = request as ExtensionMessage;
            (async () => await this.handleExtensionMessage(message, sender, sendResponse))();
            return true; // Indique que la réponse est asynchrone
        });
    }

    private async handleExtensionMessage(
        request: ExtensionMessage,
        _: chrome.runtime.MessageSender,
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
                    await this.setState(request.newState!);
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
        await chrome.storage.local.set({ state: this.state });
        const stored = await chrome.storage.local.get("state");
        console.log("stored.state", stored.state)
    }
}

new VideoManager();

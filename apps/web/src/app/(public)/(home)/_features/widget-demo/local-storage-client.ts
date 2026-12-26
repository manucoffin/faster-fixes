import type {
  CreateFeedbackData,
  CreateFeedbackResponse,
  FeedbackClient,
  FeedbackItem,
  FeedbackListResponse,
  UpdateFeedbackData,
  UpdateFeedbackResponse,
  WidgetConfig,
} from "@fasterfixes/core";

const VISITOR_PINS_KEY = "fasterfixes:demo:visitor-pins";

const DEMO_CONFIG: WidgetConfig = {
  enabled: true,
  branding: false,
};

function generateId(): string {
  return `demo-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
}

/**
 * `FeedbackClient` implementation backed entirely by `sessionStorage`. No
 * network requests. Used for the homepage demo: visitor pins survive a
 * mid-session refresh, and closing the tab clears them.
 */
export class LocalStorageFeedbackClient implements FeedbackClient {
  private readVisitorPins(): FeedbackItem[] {
    try {
      const raw = window.sessionStorage.getItem(VISITOR_PINS_KEY);
      return raw ? (JSON.parse(raw) as FeedbackItem[]) : [];
    } catch {
      return [];
    }
  }

  private writeVisitorPins(pins: FeedbackItem[]): void {
    try {
      window.sessionStorage.setItem(VISITOR_PINS_KEY, JSON.stringify(pins));
    } catch {
      // Quota exceeded or storage disabled — silently drop the write
    }
  }

  async getConfig(): Promise<WidgetConfig> {
    return DEMO_CONFIG;
  }

  async getFeedback(): Promise<FeedbackListResponse> {
    return { feedback: this.readVisitorPins() };
  }

  async createFeedback(
    data: CreateFeedbackData,
  ): Promise<CreateFeedbackResponse> {
    const item: FeedbackItem = {
      id: generateId(),
      status: "new",
      comment: data.comment,
      pageUrl: data.pageUrl,
      clickX: data.clickX ?? null,
      clickY: data.clickY ?? null,
      selector: data.selector ?? null,
      screenshotUrl: null,
      reviewer: { id: "demo-visitor", name: "You" },
      createdAt: new Date().toISOString(),
      metadata: data.metadata ?? null,
    };

    this.writeVisitorPins([...this.readVisitorPins(), item]);
    return item;
  }

  async updateFeedback(
    id: string,
    data: UpdateFeedbackData,
  ): Promise<UpdateFeedbackResponse> {
    const visitor = this.readVisitorPins();
    this.writeVisitorPins(
      visitor.map((p) => (p.id === id ? { ...p, comment: data.comment } : p)),
    );
    return { id, comment: data.comment, updatedAt: new Date().toISOString() };
  }

  async deleteFeedback(id: string): Promise<void> {
    this.writeVisitorPins(this.readVisitorPins().filter((p) => p.id !== id));
  }

  async attachScreenshot(): Promise<void> {
    // Screenshots are intentionally disabled in the demo. No-op.
  }
}

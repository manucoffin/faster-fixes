/** An Attachment as a product surface draws it: its file and a signed download. */
export type AttachmentLink = {
  id: string;
  filename: string;
  contentType: string;
  size: number;
  url: string;
};

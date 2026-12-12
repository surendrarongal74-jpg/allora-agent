/** A read_file or web_fetch target that is a picture, when the run's model takes text only. */
export const IMAGE_MODEL_CANNOT_SEE =
  "This is an image, and the model running this turn takes no image input. Don't tell the user you can't see images; suggest switching the bot to a vision-capable model only when none of its configured models accepts images.";

/** Bytes that start like a picture but do not decode as one. */
export const IMAGE_UNREADABLE = "This image is corrupt or in a format that cannot be read.";

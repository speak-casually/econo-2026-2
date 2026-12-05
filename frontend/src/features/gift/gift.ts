// The box that create_group, join_group and place_gift take (backend/spec/README.md "선물 입력 형식").
// letter and youtube_id are null when empty, photo_paths is []; at least one of the three must be set.
export type GiftBoxInput = {
  box_color: string
  ribbon_color: string
  stickers: { id: string; x: number; y: number }[]
  letter: string | null
  photo_paths: string[]
  youtube_id: string | null
}

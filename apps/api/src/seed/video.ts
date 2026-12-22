import { textDots, textWidth } from "./invoice-image.js";

/**
 * The seed's guide video (spec 039 FR-013, research R5): six seconds of H.264 Baseline in an MP4,
 * three slides of two seconds at 320 × 176. Each slide is one IDR picture whose macroblocks are
 * stored uncompressed (I_PCM), then one P picture that skips every macroblock, so it shows the
 * slide again. No encoder and no download: the bits follow ITU-T H.264 (7.3, 7.4) and the boxes
 * ISO/IEC 14496-12 and 14496-15.
 */
const SEED_VIDEO_WIDTH = 320;
const SEED_VIDEO_HEIGHT = 176;
export const SEED_VIDEO_CONTENT_TYPE = "video/mp4";
const MBS_WIDE = SEED_VIDEO_WIDTH / 16;
const MBS_HIGH = SEED_VIDEO_HEIGHT / 16;
const MBS = MBS_WIDE * MBS_HIGH;
const TIMESCALE = 1_000;
/** One picture a second: the slide, then the same slide again. */
const PICTURE_MS = 1_000;
/** H.264 Baseline, constraint sets 0 and 1 (Constrained Baseline), level 3.0. */
const PROFILE = 66;
const CONSTRAINTS = 0b1100_0000;
const LEVEL = 30;
/** mb_type of an uncompressed macroblock in an I slice (Table 7-11). */
const I_PCM = 25;

type Rgb = readonly [number, number, number];

export interface SeedSlide {
  background: Rgb;
  ink: Rgb;
  /** Upper case reads best in the 5 × 7 font; accents are dropped. */
  lines: readonly string[];
}

const GREEN: Rgb = [27, 87, 66];
const SAND: Rgb = [236, 231, 222];
const WHITE: Rgb = [255, 255, 255];
const INK: Rgb = [33, 33, 33];

/** How to get in, in three slides (the arrival block's video). */
const SEED_VIDEO_SLIDES: readonly SeedSlide[] = [
  { background: GREEN, ink: WHITE, lines: ["1. LA CAJITA", "JUNTO A LA PUERTA"] },
  { background: SAND, ink: INK, lines: ["2. EL CODIGO", "ESTA EN LA GUIA"] },
  { background: GREEN, ink: WHITE, lines: ["3. BIENVENIDOS"] },
];

/** Writes a bit string, most significant bit first (7.2). */
class BitWriter {
  private readonly bytes: number[] = [];
  private current = 0;
  private count = 0;

  bit(value: number): void {
    this.current = (this.current << 1) | (value & 1);
    this.count += 1;
    if (this.count === 8) {
      this.bytes.push(this.current);
      this.current = 0;
      this.count = 0;
    }
  }

  /** u(n) */
  u(value: number, bits: number): void {
    for (let shift = bits - 1; shift >= 0; shift -= 1) this.bit((value >>> shift) & 1);
  }

  /** ue(v), Exp-Golomb (9.1). */
  ue(value: number): void {
    const code = value + 1;
    const length = 32 - Math.clz32(code);
    this.u(0, length - 1);
    this.u(code, length);
  }

  /** se(v) (9.1.1). */
  se(value: number): void {
    this.ue(value <= 0 ? -2 * value : 2 * value - 1);
  }

  /** Zero bits up to the next byte. */
  align(): void {
    while (this.count !== 0) this.bit(0);
  }

  /** rbsp_trailing_bits() (7.3.2.11). */
  finish(): Buffer {
    this.bit(1);
    this.align();
    return Buffer.from(this.bytes);
  }
}

/** A NAL unit with its header, and emulation prevention bytes in the payload (7.4.1). */
function nal(refIdc: number, type: number, rbsp: Buffer): Buffer {
  const out = [(refIdc << 5) | type];
  let zeros = 0;
  for (const byte of rbsp) {
    if (zeros >= 2 && byte <= 3) {
      out.push(3);
      zeros = 0;
    }
    out.push(byte);
    zeros = byte === 0 ? zeros + 1 : 0;
  }
  return Buffer.from(out);
}

function sequenceParameterSet(): Buffer {
  const bits = new BitWriter();
  bits.u(PROFILE, 8);
  bits.u(CONSTRAINTS, 8);
  bits.u(LEVEL, 8);
  bits.ue(0); // seq_parameter_set_id
  bits.ue(0); // log2_max_frame_num_minus4: 16 frame numbers
  bits.ue(2); // pic_order_cnt_type 2: shown in decoding order
  bits.ue(1); // max_num_ref_frames
  bits.u(0, 1); // gaps_in_frame_num_value_allowed_flag
  bits.ue(MBS_WIDE - 1); // pic_width_in_mbs_minus1
  bits.ue(MBS_HIGH - 1); // pic_height_in_map_units_minus1
  bits.u(1, 1); // frame_mbs_only_flag
  bits.u(1, 1); // direct_8x8_inference_flag
  bits.u(0, 1); // frame_cropping_flag
  bits.u(0, 1); // vui_parameters_present_flag
  return nal(3, 7, bits.finish());
}

function pictureParameterSet(): Buffer {
  const bits = new BitWriter();
  bits.ue(0); // pic_parameter_set_id
  bits.ue(0); // seq_parameter_set_id
  bits.u(0, 1); // entropy_coding_mode_flag: CAVLC
  bits.u(0, 1); // bottom_field_pic_order_in_frame_present_flag
  bits.ue(0); // num_slice_groups_minus1
  bits.ue(0); // num_ref_idx_l0_default_active_minus1
  bits.ue(0); // num_ref_idx_l1_default_active_minus1
  bits.u(0, 1); // weighted_pred_flag
  bits.u(0, 2); // weighted_bipred_idc
  bits.se(0); // pic_init_qp_minus26
  bits.se(0); // pic_init_qs_minus26
  bits.se(0); // chroma_qp_index_offset
  bits.u(1, 1); // deblocking_filter_control_present_flag
  bits.u(0, 1); // constrained_intra_pred_flag
  bits.u(0, 1); // redundant_pic_cnt_present_flag
  return nal(3, 8, bits.finish());
}

/** A slide's pixels as 8-bit 4:2:0 in BT.601's video range: Y, then Cb and Cr at half size. */
function slidePlanes(slide: SeedSlide): { y: Uint8Array; cb: Uint8Array; cr: Uint8Array } {
  const width = SEED_VIDEO_WIDTH;
  const height = SEED_VIDEO_HEIGHT;
  const rgb = new Uint8Array(width * height * 3);
  for (let at = 0; at < width * height; at += 1) rgb.set(slide.background, at * 3);
  const scale = 3;
  const lineHeight = 10 * scale;
  let top = Math.round((height - (slide.lines.length * lineHeight - 3 * scale)) / 2);
  for (const line of slide.lines) {
    const left = Math.round((width - textWidth(line, scale)) / 2);
    textDots(line, left, top, scale, (x, y, size) => {
      for (let row = y; row < Math.min(height, y + size); row += 1) {
        for (let col = x; col < Math.min(width, x + size); col += 1) {
          rgb.set(slide.ink, (row * width + col) * 3);
        }
      }
    });
    top += lineHeight;
  }

  const clamp = (value: number, low: number, high: number) =>
    Math.min(high, Math.max(low, Math.round(value)));
  const y = new Uint8Array(width * height);
  const cb = new Uint8Array((width / 2) * (height / 2));
  const cr = new Uint8Array((width / 2) * (height / 2));
  for (let at = 0; at < width * height; at += 1) {
    const [r, g, b] = [rgb[at * 3]!, rgb[at * 3 + 1]!, rgb[at * 3 + 2]!];
    y[at] = clamp(16 + (65.738 * r + 129.057 * g + 25.064 * b) / 256, 16, 235);
  }
  for (let row = 0; row < height / 2; row += 1) {
    for (let col = 0; col < width / 2; col += 1) {
      let u = 0;
      let v = 0;
      for (const [dy, dx] of [
        [0, 0],
        [0, 1],
        [1, 0],
        [1, 1],
      ] as const) {
        const at = ((row * 2 + dy) * width + col * 2 + dx) * 3;
        const [r, g, b] = [rgb[at]!, rgb[at + 1]!, rgb[at + 2]!];
        u += 128 + (-37.945 * r - 74.494 * g + 112.439 * b) / 256;
        v += 128 + (112.439 * r - 94.154 * g - 18.285 * b) / 256;
      }
      cb[row * (width / 2) + col] = clamp(u / 4, 16, 240);
      cr[row * (width / 2) + col] = clamp(v / 4, 16, 240);
    }
  }
  return { y, cb, cr };
}

/** An IDR picture of I_PCM macroblocks (7.3.3, 7.3.4, 7.3.5). */
function idrSlice(slide: SeedSlide, idrPicId: number): Buffer {
  const planes = slidePlanes(slide);
  const bits = new BitWriter();
  bits.ue(0); // first_mb_in_slice
  bits.ue(7); // slice_type: I, as every slice of the picture
  bits.ue(0); // pic_parameter_set_id
  bits.u(0, 4); // frame_num
  bits.ue(idrPicId); // consecutive IDR pictures differ
  bits.u(0, 1); // no_output_of_prior_pics_flag
  bits.u(0, 1); // long_term_reference_flag
  bits.se(0); // slice_qp_delta
  bits.ue(1); // disable_deblocking_filter_idc: no filter
  const width = SEED_VIDEO_WIDTH;
  for (let mb = 0; mb < MBS; mb += 1) {
    const mbX = mb % MBS_WIDE;
    const mbY = Math.floor(mb / MBS_WIDE);
    bits.ue(I_PCM);
    bits.align(); // pcm_alignment_zero_bit
    for (let row = 0; row < 16; row += 1) {
      for (let col = 0; col < 16; col += 1) {
        bits.u(planes.y[(mbY * 16 + row) * width + mbX * 16 + col]!, 8);
      }
    }
    for (const plane of [planes.cb, planes.cr]) {
      for (let row = 0; row < 8; row += 1) {
        for (let col = 0; col < 8; col += 1) {
          bits.u(plane[(mbY * 8 + row) * (width / 2) + mbX * 8 + col]!, 8);
        }
      }
    }
  }
  return nal(3, 5, bits.finish());
}

/** A P picture that skips every macroblock: the previous picture again. */
function repeatSlice(frameNum: number): Buffer {
  const bits = new BitWriter();
  bits.ue(0); // first_mb_in_slice
  bits.ue(5); // slice_type: P, as every slice of the picture
  bits.ue(0); // pic_parameter_set_id
  bits.u(frameNum, 4); // frame_num
  bits.u(0, 1); // num_ref_idx_active_override_flag
  bits.u(0, 1); // ref_pic_list_modification_flag_l0
  bits.u(0, 1); // adaptive_ref_pic_marking_mode_flag
  bits.se(0); // slice_qp_delta
  bits.ue(1); // disable_deblocking_filter_idc
  bits.ue(MBS); // mb_skip_run: all of them
  return nal(2, 1, bits.finish());
}

const u8 = (value: number) => Buffer.from([value & 0xff]);
function u16(value: number): Buffer {
  const out = Buffer.alloc(2);
  out.writeUInt16BE(value & 0xffff);
  return out;
}
function u32(value: number): Buffer {
  const out = Buffer.alloc(4);
  out.writeUInt32BE(value >>> 0);
  return out;
}
const zeros = (length: number) => Buffer.alloc(length);
const MATRIX = Buffer.concat(
  [0x0001_0000, 0, 0, 0, 0x0001_0000, 0, 0, 0, 0x4000_0000].map((value) => u32(value)),
);

function box(type: string, ...parts: Buffer[]): Buffer {
  const body = Buffer.concat(parts);
  const head = Buffer.alloc(8);
  head.writeUInt32BE(8 + body.length);
  head.write(type, 4, "latin1");
  return Buffer.concat([head, body]);
}

function fullBox(type: string, flags: number, ...parts: Buffer[]): Buffer {
  return box(type, u32(flags), ...parts);
}

function movieBox(
  sps: Buffer,
  pps: Buffer,
  sizes: readonly number[],
  keys: readonly number[],
  dataOffset: number,
): Buffer {
  const duration = sizes.length * PICTURE_MS;
  const avcC = box(
    "avcC",
    u8(1),
    u8(PROFILE),
    u8(CONSTRAINTS),
    u8(LEVEL),
    u8(0xff), // four-byte NAL lengths
    u8(0xe1), // one sequence parameter set
    u16(sps.length),
    sps,
    u8(1),
    u16(pps.length),
    pps,
  );
  const avc1 = box(
    "avc1",
    zeros(6),
    u16(1), // data_reference_index
    zeros(16),
    u16(SEED_VIDEO_WIDTH),
    u16(SEED_VIDEO_HEIGHT),
    u32(0x0048_0000),
    u32(0x0048_0000),
    u32(0),
    u16(1), // frame_count
    zeros(32), // compressorname
    u16(0x0018),
    u16(0xffff),
    avcC,
  );
  const sampleTable = box(
    "stbl",
    fullBox("stsd", 0, u32(1), avc1),
    fullBox("stts", 0, u32(1), u32(sizes.length), u32(PICTURE_MS)),
    fullBox("stss", 0, u32(keys.length), ...keys.map((key) => u32(key))),
    fullBox("stsc", 0, u32(1), u32(1), u32(sizes.length), u32(1)),
    fullBox("stsz", 0, u32(0), u32(sizes.length), ...sizes.map((size) => u32(size))),
    fullBox("stco", 0, u32(1), u32(dataOffset)),
  );
  const media = box(
    "mdia",
    fullBox("mdhd", 0, u32(0), u32(0), u32(TIMESCALE), u32(duration), u16(0x55c4), u16(0)),
    fullBox("hdlr", 0, u32(0), Buffer.from("vide", "latin1"), zeros(12), Buffer.from("Video\0")),
    box(
      "minf",
      fullBox("vmhd", 1, zeros(8)),
      box("dinf", fullBox("dref", 0, u32(1), fullBox("url ", 1))),
      sampleTable,
    ),
  );
  const track = box(
    "trak",
    fullBox(
      "tkhd",
      3, // enabled, in the movie
      u32(0),
      u32(0),
      u32(1), // track_ID
      u32(0),
      u32(duration),
      zeros(8),
      u16(0),
      u16(0),
      u16(0),
      u16(0),
      MATRIX,
      u32(SEED_VIDEO_WIDTH << 16),
      u32(SEED_VIDEO_HEIGHT << 16),
    ),
    media,
  );
  return box(
    "moov",
    fullBox(
      "mvhd",
      0,
      u32(0),
      u32(0),
      u32(TIMESCALE),
      u32(duration),
      u32(0x0001_0000), // rate 1.0
      u16(0x0100), // volume 1.0
      zeros(10),
      MATRIX,
      zeros(24),
      u32(2), // next_track_ID
    ),
    track,
  );
}

/** The MP4: `ftyp`, then `moov`, then `mdat`, so a player can start before the end arrives. */
export function seedVideo(slides: readonly SeedSlide[] = SEED_VIDEO_SLIDES): Buffer {
  const sps = sequenceParameterSet();
  const pps = pictureParameterSet();
  const samples: Buffer[] = [];
  const keys: number[] = [];
  slides.forEach((slide, index) => {
    keys.push(samples.length + 1);
    samples.push(idrSlice(slide, index));
    samples.push(repeatSlice(1));
  });
  const framed = samples.map((sample) => Buffer.concat([u32(sample.length), sample]));
  const sizes = framed.map((sample) => sample.length);
  const ftyp = box(
    "ftyp",
    Buffer.from("isom", "latin1"),
    u32(0x200),
    Buffer.from("isomiso2avc1mp41", "latin1"),
  );
  // The offset is a fixed-size field, so the movie box's size doesn't depend on it.
  const size = movieBox(sps, pps, sizes, keys, 0).length;
  const moov = movieBox(sps, pps, sizes, keys, ftyp.length + size + 8);
  return Buffer.concat([ftyp, moov, box("mdat", ...framed)]);
}

$ErrorActionPreference = "Stop"

$scriptDir = Split-Path -Parent $MyInvocation.MyCommand.Path
$projectDir = Split-Path -Parent $scriptDir
$lexiconPath = Join-Path $scriptDir "lexicon.txt"
$outputPath = Join-Path $projectDir "puzzles.js"

$csharpCode = @"
using System;
using System.Collections.Generic;
using System.Globalization;
using System.IO;
using System.Linq;
using System.Text;

public class LexEntry {
    public string Word;
    public int Diff;
    public string Theme;
    public string Clue;
}

public class ClueRef {
    public int WordId;
    public string Arrow; // R, D, TR, LD, BR, RD
    public string Text;
}

public class PlacedWord {
    public int Id;
    public string Word;
    public string Clue;
    public string Theme;
    public int Row;
    public int Col;
    public string Dir; // H or V
    public int ClueRow;
    public int ClueCol;
    public string Arrow;
}

public class BoardState {
    public int Size;
    public char[,] Letters;
    public bool[,] HasH;
    public bool[,] HasV;
    public List<ClueRef>[,] Clues;
    public List<PlacedWord> Words;
    public HashSet<string> UsedWords;
    public int Intersections;

    public BoardState(int size) {
        Size = size;
        Letters = new char[size, size];
        HasH = new bool[size, size];
        HasV = new bool[size, size];
        Clues = new List<ClueRef>[size, size];
        for (int r = 0; r < size; r++)
            for (int c = 0; c < size; c++)
                Clues[r, c] = new List<ClueRef>();
        Words = new List<PlacedWord>();
        UsedWords = new HashSet<string>();
        Intersections = 0;
    }

    public int LetterCount() {
        int n = 0;
        for (int r = 0; r < Size; r++)
            for (int c = 0; c < Size; c++)
                if (Letters[r, c] != '\0') n++;
        return n;
    }
}

public class CengelGenerator {
    static readonly CultureInfo TrCulture = new CultureInfo("tr-TR");
    static readonly HashSet<char> ValidTrChars = new HashSet<char>(
        "ABCÇDEFGĞHIİJKLMNOÖPRSŞTUÜVYZ".ToCharArray()
    );

    public static List<LexEntry> LoadLexicon(string path) {
        var list = new List<LexEntry>();
        var seen = new HashSet<string>();
        foreach (var rawLine in File.ReadAllLines(path, Encoding.UTF8)) {
            var line = rawLine.Trim();
            if (string.IsNullOrEmpty(line) || line.StartsWith("#")) continue;
            var parts = line.Split('|');
            if (parts.Length < 4) continue;
            var word = parts[0].Trim().ToUpper(TrCulture);
            var clue = parts[3].Trim();
            if (clue == "Atla" || clue.Contains("(GEÇ)") || clue.Contains("(ACİL)") || clue.Contains("(ADİL)") ||
                clue.Contains("(DİNİ)") || clue.Contains("(GİŞE)") || clue.Contains("(KÜBA)") || clue.Contains("(KUĞU)") ||
                clue.Contains("(PİDE)") || clue.Contains("(RAVİ)") || clue.Contains("(SABİ)") || clue.Contains("(SAFİ)") ||
                clue.Contains("(VASİ)") || clue.Contains("(VİDA)") || clue.Contains("(YİNE)") || clue.Contains("(YÖRE)") ||
                clue.Contains("(FASİH)") || clue.Contains("(KISMİ)") || clue.Contains("(WATT)"))
                continue;
            if (word.Length < 2 || word.Length > 11) continue;
            bool ok = true;
            foreach (char ch in word) {
                if (!ValidTrChars.Contains(ch)) { ok = false; break; }
            }
            if (!ok) continue;
            if (seen.Contains(word)) continue;
            int diff = 1;
            int.TryParse(parts[1].Trim(), out diff);
            if (diff < 1) diff = 1;
            if (diff > 4) diff = 4;
            string theme = parts[2].Trim();
            seen.Add(word);
            list.Add(new LexEntry { Word = word, Diff = diff, Theme = theme, Clue = clue });
        }
        return list;
    }

    static bool FindClueSpot(BoardState b, int r, int c, string dir, out int cr, out int cc, out string arrow) {
        cr = -1; cc = -1; arrow = "";
        int[,] candidates;
        string[] arrows;
        if (dir == "H") {
            // Prefer left cell (R), then top cell (TR), then bottom cell (BR)
            candidates = new int[,] { { r, c - 1 }, { r - 1, c }, { r + 1, c } };
            arrows = new string[] { "R", "TR", "BR" };
        } else {
            // Prefer top cell (D), then left cell (LD), then right cell (RD)
            candidates = new int[,] { { r - 1, c }, { r, c - 1 }, { r, c + 1 } };
            arrows = new string[] { "D", "LD", "RD" };
        }

        // First pass: prefer empty clue cells (0 clues)
        for (int pass = 0; pass < 2; pass++) {
            int maxExisting = (pass == 0) ? 0 : 1;
            for (int k = 0; k < 3; k++) {
                int nr = candidates[k, 0];
                int nc = candidates[k, 1];
                if (nr < 0 || nr >= b.Size || nc < 0 || nc >= b.Size) continue;
                if (b.Letters[nr, nc] != '\0') continue;
                var cl = b.Clues[nr, nc];
                if (cl.Count > maxExisting) continue;
                // Avoid putting two identical-direction arrows or confusing combos in the same clue cell
                bool conflict = false;
                foreach (var existing in cl) {
                    if (existing.Arrow == arrows[k]) { conflict = true; break; }
                    // Keep split cells clean: ideally one horizontal-ish and one vertical-ish
                    bool exH = (existing.Arrow == "R" || existing.Arrow == "TR" || existing.Arrow == "BR");
                    bool curH = (arrows[k] == "R" || arrows[k] == "TR" || arrows[k] == "BR");
                    if (exH == curH) { conflict = true; break; }
                }
                if (conflict) continue;
                cr = nr; cc = nc; arrow = arrows[k];
                return true;
            }
        }
        return false;
    }

    static bool CanPlace(BoardState b, string word, int r, int c, string dir, bool requireIntersection, out int crosses, out int cr, out int cc, out string arrow) {
        crosses = 0; cr = -1; cc = -1; arrow = "";
        int dr = (dir == "V") ? 1 : 0;
        int dc = (dir == "H") ? 1 : 0;
        int len = word.Length;

        // Keep row 0 and col 0 as the classic çengel bulmaca clue frame
        if (r < 1 || c < 1) return false;
        int endR = r + (len - 1) * dr;
        int endC = c + (len - 1) * dc;
        if (endR >= b.Size || endC >= b.Size) return false;

        // Cell before start and cell after end must NOT be letters
        int prevR = r - dr, prevC = c - dc;
        if (prevR >= 0 && prevC >= 0 && b.Letters[prevR, prevC] != '\0') return false;
        int nextR = r + len * dr, nextC = c + len * dc;
        if (nextR < b.Size && nextC < b.Size && b.Letters[nextR, nextC] != '\0') return false;

        for (int i = 0; i < len; i++) {
            int rr = r + i * dr;
            int cc2 = c + i * dc;
            char existing = b.Letters[rr, cc2];
            if (existing != '\0') {
                if (existing != word[i]) return false;
                if (dir == "H" && b.HasH[rr, cc2]) return false;
                if (dir == "V" && b.HasV[rr, cc2]) return false;
                crosses++;
            } else {
                // Cannot overwrite an already-used clue cell
                if (b.Clues[rr, cc2].Count > 0) return false;
                // Perpendicular neighbors must not be letters (prevents accidental invalid adjacent runs)
                int p1r = rr - dc, p1c = cc2 - dr;
                int p2r = rr + dc, p2c = cc2 + dr;
                if (p1r >= 0 && p1r < b.Size && p1c >= 0 && p1c < b.Size && b.Letters[p1r, p1c] != '\0') return false;
                if (p2r >= 0 && p2r < b.Size && p2c >= 0 && p2c < b.Size && b.Letters[p2r, p2c] != '\0') return false;
            }
        }

        if (requireIntersection && crosses == 0) return false;

        // Must have a valid clue cell that does NOT overlap the word itself
        if (!FindClueSpot(b, r, c, dir, out cr, out cc, out arrow)) return false;

        return true;
    }

    static void DoPlace(BoardState b, LexEntry entry, int r, int c, string dir, int cr, int cc, string arrow, int crosses) {
        int dr = (dir == "V") ? 1 : 0;
        int dc = (dir == "H") ? 1 : 0;
        int wid = b.Words.Count + 1;
        for (int i = 0; i < entry.Word.Length; i++) {
            int rr = r + i * dr;
            int cc2 = c + i * dc;
            b.Letters[rr, cc2] = entry.Word[i];
            if (dir == "H") b.HasH[rr, cc2] = true;
            else b.HasV[rr, cc2] = true;
        }
        b.Clues[cr, cc].Add(new ClueRef { WordId = wid, Arrow = arrow, Text = entry.Clue });
        b.Words.Add(new PlacedWord {
            Id = wid,
            Word = entry.Word,
            Clue = entry.Clue,
            Theme = entry.Theme,
            Row = r,
            Col = c,
            Dir = dir,
            ClueRow = cr,
            ClueCol = cc,
            Arrow = arrow
        });
        b.UsedWords.Add(entry.Word);
        b.Intersections += crosses;
    }

    static BoardState BuildOneAttempt(int size, List<LexEntry> pool, Dictionary<char, List<LexEntry>> byLetter, Dictionary<string, int> globalUsage, string preferredTheme, int maxWordLen, int targetWords, int anchorLimit, int checkLimit, Random rng) {
        var b = new BoardState(size);

        // Pick a strong starter word near the center so large grids (22x22, 39x39) grow evenly in all directions
        var starters = pool.Where(e =>
            e.Word.Length >= Math.Min(5, size - 2) &&
            e.Word.Length <= Math.Min(maxWordLen, size - 1)
        ).OrderBy(e => globalUsage.ContainsKey(e.Word) ? globalUsage[e.Word] : 0)
         .ThenBy(e => (preferredTheme != "" && e.Theme == preferredTheme) ? 0 : 1)
         .ThenBy(e => rng.Next())
         .Take(25)
         .ToList();

        if (starters.Count == 0) return b;
        var first = starters[rng.Next(starters.Count)];
        int startR, startC;
        if (size >= 13) {
            int midR = size / 2;
            int midC = Math.Max(1, (size - first.Word.Length) / 2);
            startR = Math.Max(1, Math.Min(size - 2, midR + rng.Next(-2, 3)));
            startC = Math.Max(1, Math.Min(size - first.Word.Length, midC + rng.Next(-2, 3)));
        } else {
            startR = 1 + rng.Next(Math.Max(1, Math.Min(3, size - 2)));
            startC = 1 + rng.Next(Math.Max(1, size - first.Word.Length));
        }
        int cr, cc, crosses;
        string arrow;
        if (CanPlace(b, first.Word, startR, startC, "H", false, out crosses, out cr, out cc, out arrow)) {
            DoPlace(b, first, startR, startC, "H", cr, cc, arrow, crosses);
        } else {
            return b;
        }

        // Iteratively expand by anchoring on existing letters
        int maxRounds = targetWords * 3 + 20;
        int misses = 0;
        double center = size / 2.0;

        for (int round = 0; round < maxRounds && b.Words.Count < targetWords; round++) {
            var anchors = new List<Tuple<int, int, char, string>>();
            for (int r = 1; r < size; r++) {
                for (int c = 1; c < size; c++) {
                    char ch = b.Letters[r, c];
                    if (ch == '\0') continue;
                    if (!b.HasV[r, c]) anchors.Add(Tuple.Create(r, c, ch, "V"));
                    if (!b.HasH[r, c]) anchors.Add(Tuple.Create(r, c, ch, "H"));
                }
            }
            if (anchors.Count == 0) break;

            // Shuffle anchors
            for (int i = anchors.Count - 1; i > 0; i--) {
                int j = rng.Next(i + 1);
                var tmp = anchors[i]; anchors[i] = anchors[j]; anchors[j] = tmp;
            }

            // On large boards, bias anchor order slightly toward the outer frontier so the whole 22x22 / 39x39 fills nicely
            if (size >= 20 && (round % 2 == 0) && anchors.Count > anchorLimit) {
                anchors = anchors.Take(anchorLimit * 2)
                    .OrderByDescending(a => Math.Abs(a.Item1 - center) + Math.Abs(a.Item2 - center))
                    .ToList();
            }

            LexEntry bestEntry = null;
            int bestR = -1, bestC = -1, bestCR = -1, bestCC = -1, bestCrosses = 0;
            string bestDir = "", bestArrow = "";
            double bestScore = -1e9;

            int hCount = b.Words.Count(w => w.Dir == "H");
            int vCount = b.Words.Count - hCount;

            int anchorSample = Math.Min(anchors.Count, anchorLimit);
            for (int a = 0; a < anchorSample; a++) {
                var anc = anchors[a];
                int ar = anc.Item1, ac = anc.Item2;
                char ach = anc.Item3;
                string dir = anc.Item4;
                if (!byLetter.ContainsKey(ach)) continue;
                var candidates = byLetter[ach];
                int candCount = candidates.Count;
                int checks = Math.Min(candCount, checkLimit);
                for (int k = 0; k < checks; k++) {
                    var cand = candidates[rng.Next(candCount)];
                    if (cand.Word.Length > maxWordLen) continue;
                    if (b.UsedWords.Contains(cand.Word)) continue;

                    for (int pos = 0; pos < cand.Word.Length; pos++) {
                        if (cand.Word[pos] != ach) continue;
                        int wr = (dir == "V") ? ar - pos : ar;
                        int wc = (dir == "H") ? ac - pos : ac;
                        int xCross, xCR, xCC;
                        string xArrow;
                        if (CanPlace(b, cand.Word, wr, wc, dir, true, out xCross, out xCR, out xCC, out xArrow)) {
                            int usage = globalUsage.ContainsKey(cand.Word) ? globalUsage[cand.Word] : 0;
                            double score = 0;
                            score += xCross * 16.0;
                            score += cand.Word.Length * (size >= 20 ? 3.2 : 2.5);
                            if (xArrow == "R" || xArrow == "D") score += 4.0;
                            if (b.Clues[xCR, xCC].Count == 0) score += 1.5;
                            if (preferredTheme != "" && cand.Theme == preferredTheme) score += 5.0;
                            score -= usage * 4.5;
                            if (dir == "H" && hCount < vCount) score += 3.5;
                            if (dir == "V" && vCount < hCount) score += 3.5;
                            score += rng.NextDouble() * 2.0;

                            if (score > bestScore) {
                                bestScore = score;
                                bestEntry = cand;
                                bestR = wr; bestC = wc; bestDir = dir;
                                bestCR = xCR; bestCC = xCC; bestArrow = xArrow;
                                bestCrosses = xCross;
                            }
                        }
                    }
                }
            }

            if (bestEntry == null) {
                misses++;
                if (misses >= 4) break;
                continue;
            }
            misses = 0;
            DoPlace(b, bestEntry, bestR, bestC, bestDir, bestCR, bestCC, bestArrow, bestCrosses);
        }

        return b;
    }

    static bool ValidateBoard(BoardState b, out string error) {
        error = "";
        if (b.Words.Count < 5) { error = "Too few words: " + b.Words.Count; return false; }

        // 1. Verify every placed word matches grid and clue cell
        var hMap = new HashSet<string>();
        var vMap = new HashSet<string>();
        var dupCheck = new HashSet<string>();

        foreach (var w in b.Words) {
            if (!dupCheck.Add(w.Word)) { error = "Duplicate word: " + w.Word; return false; }
            int dr = (w.Dir == "V") ? 1 : 0;
            int dc = (w.Dir == "H") ? 1 : 0;
            for (int i = 0; i < w.Word.Length; i++) {
                int rr = w.Row + i * dr;
                int cc = w.Col + i * dc;
                if (rr < 0 || rr >= b.Size || cc < 0 || cc >= b.Size) { error = "Out of bounds"; return false; }
                if (b.Letters[rr, cc] != w.Word[i]) { error = "Letter mismatch at " + rr + "," + cc; return false; }
            }
            if (w.ClueRow < 0 || w.ClueRow >= b.Size || w.ClueCol < 0 || w.ClueCol >= b.Size) { error = "Clue OOB"; return false; }
            if (b.Letters[w.ClueRow, w.ClueCol] != '\0') { error = "Clue overlaps letter"; return false; }
            if (b.Clues[w.ClueRow, w.ClueCol].Count > 2) { error = "More than 2 clues in cell"; return false; }

            string key = w.Row + "," + w.Col + "," + w.Word.Length;
            if (w.Dir == "H") hMap.Add(key); else vMap.Add(key);
        }

        // 2. Verify EVERY maximal H run of len >= 2 is in hMap
        for (int r = 0; r < b.Size; r++) {
            int c = 0;
            while (c < b.Size) {
                if (b.Letters[r, c] != '\0') {
                    int start = c;
                    while (c < b.Size && b.Letters[r, c] != '\0') c++;
                    int len = c - start;
                    if (len >= 2) {
                        string key = r + "," + start + "," + len;
                        if (!hMap.Contains(key)) { error = "Unlisted H run at " + key; return false; }
                    }
                } else c++;
            }
        }

        // 3. Verify EVERY maximal V run of len >= 2 is in vMap
        for (int c = 0; c < b.Size; c++) {
            int r = 0;
            while (r < b.Size) {
                if (b.Letters[r, c] != '\0') {
                    int start = r;
                    while (r < b.Size && b.Letters[r, c] != '\0') r++;
                    int len = r - start;
                    if (len >= 2) {
                        string key = start + "," + c + "," + len;
                        if (!vMap.Contains(key)) { error = "Unlisted V run at " + key; return false; }
                    }
                } else r++;
            }
        }

        // 4. Verify single connected component of all letter cells
        int totalLetters = b.LetterCount();
        int sr = -1, sc = -1;
        for (int r = 0; r < b.Size && sr == -1; r++)
            for (int c = 0; c < b.Size && sr == -1; c++)
                if (b.Letters[r, c] != '\0') { sr = r; sc = c; }
        var vis = new bool[b.Size, b.Size];
        var q = new Queue<Tuple<int, int>>();
        q.Enqueue(Tuple.Create(sr, sc));
        vis[sr, sc] = true;
        int reached = 0;
        int[] drs = { -1, 1, 0, 0 };
        int[] dcs = { 0, 0, -1, 1 };
        while (q.Count > 0) {
            var cur = q.Dequeue();
            reached++;
            for (int d = 0; d < 4; d++) {
                int nr = cur.Item1 + drs[d], nc = cur.Item2 + dcs[d];
                if (nr >= 0 && nr < b.Size && nc >= 0 && nc < b.Size && !vis[nr, nc] && b.Letters[nr, nc] != '\0') {
                    vis[nr, nc] = true;
                    q.Enqueue(Tuple.Create(nr, nc));
                }
            }
        }
        if (reached != totalLetters) { error = "Disconnected grid: " + reached + "/" + totalLetters; return false; }

        return true;
    }

    static string JsEscape(string s) {
        return s.Replace("\\", "\\\\").Replace("\"", "\\\"").Replace("\r", "").Replace("\n", " ");
    }

    public static string GenerateAll(string lexiconPath, string outputPath) {
        var allEntries = LoadLexicon(lexiconPath);
        var rng = new Random(20261201);
        var globalUsage = new Dictionary<string, int>();

        string[] tierNames = { "", "Kolay", "Orta", "Zor", "Uzman" };
        string[] themes = { "Günlük", "Doğa", "Coğrafya", "Mutfak", "Kültür", "Tarih", "Bilim", "Sanat", "Edebiyat", "Spor" };
        string[] titles = {
            "Günaydın", "Çay Saati", "İlk Adım", "Bahar Esintisi", "Mutfak Keyfi",
            "Güneşli Sabah", "Doğa Yürüyüşü", "Hafta Sonu", "Kahve Molası", "Kısa Gezi",
            "Köy Yolu", "Deniz Havası", "Oyun Vakti", "Sıcak Simit", "Parkta Huzur",
            "Renkli Dünya", "Kitap Köşesi", "Şehir Turu", "Mevsimler", "Çiçek Bahçesi",
            "Dost Sohbeti", "Yıldızlı Gece", "Rüzgar Gülü", "Pazar Keyfi", "Kolay Finali",

            "Ege Esintisi", "Anadolu Yolu", "Tarih İzleri", "Spor Tutkusu", "Müzik Şöleni",
            "Lezzet Durağı", "Gökyüzü", "Bilim Merakı", "Şiir Vakti", "Kültür Hazinesi",
            "Boğaz Manzarası", "Orman Derinliği", "Olimpiyat Ruhu", "Sanat Galerisi", "İpek Yolu",
            "Karadeniz Dalgası", "Akdeniz Güneşi", "Keşif Zamanı", "Eski İstanbul", "Sofrada Bereket",
            "Mimarlık İzleri", "Doğa Harikası", "Kelime Köprüsü", "Zihin Jimnastiği", "Orta Finali",

            "Usta İşi", "Osmanlı Mirası", "Bilim ve Keşif", "Klasik Ezgiler", "Yüksek Zirve",
            "Edebiyat Rüzgarı", "Coğrafya Atlası", "Strateji Tahtası", "Gizemli Kelimeler", "Tarih Koridoru",
            "Yıldızlararası", "Kadim Şehirler", "Mutfak Sırları", "Doğa Kanunu", "Felsefe Taşı",
            "Sahne Işıkları", "Altın Oran", "Kervansaray", "Büyük Yarış", "Kelime Labirenti",
            "Denizler Altında", "Gönül Dili", "Bozkırın Sesi", "İnce Ayar", "Zor Finali",

            "Üstat Meydanı", "Büyük İmparatorluk", "Kozmik Yolculuk", "Divan Hazinesi", "Dört Kıta",
            "Bilgelik Kapısı", "Derin Okyanus", "Şampiyonlar", "Sanatın Zirvesi", "Sözlük Ustası",
            "Zaman Tüneli", "Akıl Oyunları", "Kültür Mozaiği", "Bilim Öncüleri", "Tarihi Destan",
            "Kusursuz Denge", "Efsane İzinde", "Ufuk Çizgisi", "Ustaların Seçkisi", "Zirveye Doğru",
            "Sınır Ötesi", "Büyük Sınav", "Altın Kelimeler", "Efsane Bölümü", "Büyük Usta Finali"
        };

        var sb = new StringBuilder();
        sb.AppendLine("// Otomatik uretilmis ve %100 dogrulanmis 100 Turkce Cengel Bulmaca verisi");
        sb.AppendLine("window.PUZZLES = [");

        int totalWordsAll = 0;
        int totalUniqueWords = 0;
        var allUsedSet = new HashSet<string>();

        // Pre-build pools & letter indices per tier (4 tiers) so we don't rebuild 100 times!
        var tierPools = new Dictionary<int, List<LexEntry>>();
        var tierByLetter = new Dictionary<int, Dictionary<char, List<LexEntry>>>();
        int[] tierMaxDiffs = { 0, 1, 2, 3, 4 };
        int[] tierMaxLens  = { 0, 6, 10, 11, 11 };
        for (int t = 1; t <= 4; t++) {
            var p = allEntries.Where(e => e.Diff <= tierMaxDiffs[t] && e.Word.Length <= tierMaxLens[t]).ToList();
            tierPools[t] = p;
            var bl = new Dictionary<char, List<LexEntry>>();
            foreach (var e in p) {
                var charsInWord = new HashSet<char>(e.Word);
                foreach (char ch in charsInWord) {
                    if (!bl.ContainsKey(ch)) bl[ch] = new List<LexEntry>();
                    bl[ch].Add(e);
                }
            }
            tierByLetter[t] = bl;
        }

        for (int level = 1; level <= 100; level++) {
            int tier, size, maxWordLen, targetWords, attempts, anchorLimit, checkLimit;
            if (level <= 25) {
                tier = 1; size = 7;  maxWordLen = 6;  targetWords = 12;  attempts = 35; anchorLimit = 28; checkLimit = 80;
            } else if (level <= 50) {
                tier = 2; size = 13; maxWordLen = 10; targetWords = 38;  attempts = 18; anchorLimit = 28; checkLimit = 75;
            } else if (level <= 75) {
                tier = 3; size = 22; maxWordLen = 11; targetWords = 105; attempts = 5;  anchorLimit = 26; checkLimit = 60;
            } else {
                tier = 4; size = 39; maxWordLen = 11; targetWords = 260; attempts = 2;  anchorLimit = 28; checkLimit = 55;
            }

            string preferredTheme = themes[(level - 1) % themes.Length];
            var pool = tierPools[tier];
            var byLetter = tierByLetter[tier];

            BoardState bestBoard = null;
            double bestBoardScore = -1e9;

            for (int att = 0; att < attempts; att++) {
                var cand = BuildOneAttempt(size, pool, byLetter, globalUsage, preferredTheme, maxWordLen, targetWords, anchorLimit, checkLimit, rng);
                string err;
                if (!ValidateBoard(cand, out err)) continue;
                int letters = cand.LetterCount();
                int hCount = cand.Words.Count(w => w.Dir == "H");
                int vCount = cand.Words.Count - hCount;
                double balance = 1.0 - Math.Abs(hCount - vCount) / (double)Math.Max(1, cand.Words.Count);
                int freshCount = cand.Words.Count(w => !globalUsage.ContainsKey(w.Word));
                double score = cand.Words.Count * 10.0 + letters * 2.5 + cand.Intersections * 8.0 + balance * 12.0 + freshCount * 3.0;
                if (score > bestBoardScore) {
                    bestBoardScore = score;
                    bestBoard = cand;
                }
            }

            if (bestBoard == null) {
                throw new Exception("Failed to build valid puzzle for level " + level);
            }

            // Final strict validation
            string finalErr;
            if (!ValidateBoard(bestBoard, out finalErr)) {
                throw new Exception("Validation failed for level " + level + ": " + finalErr);
            }

            foreach (var w in bestBoard.Words) {
                if (!globalUsage.ContainsKey(w.Word)) globalUsage[w.Word] = 0;
                globalUsage[w.Word]++;
                allUsedSet.Add(w.Word);
            }
            totalWordsAll += bestBoard.Words.Count;

            // Emit compact JSON object for this puzzle
            sb.Append("  {");
            sb.Append("\"id\":").Append(level);
            sb.Append(",\"title\":\"").Append(JsEscape(titles[level - 1])).Append("\"");
            sb.Append(",\"tier\":").Append(tier);
            sb.Append(",\"difficulty\":\"").Append(tierNames[tier]).Append("\"");
            sb.Append(",\"theme\":\"").Append(JsEscape(preferredTheme)).Append("\"");
            sb.Append(",\"size\":").Append(size);

            // Grid rows as strings: '.' for empty/clue/block, letter char for letter cells
            sb.Append(",\"grid\":[");
            for (int r = 0; r < size; r++) {
                if (r > 0) sb.Append(",");
                sb.Append("\"");
                for (int c = 0; c < size; c++) {
                    sb.Append(bestBoard.Letters[r, c] == '\0' ? '.' : bestBoard.Letters[r, c]);
                }
                sb.Append("\"");
            }
            sb.Append("]");

            // Words list
            sb.Append(",\"words\":[");
            for (int i = 0; i < bestBoard.Words.Count; i++) {
                var w = bestBoard.Words[i];
                if (i > 0) sb.Append(",");
                sb.Append("{\"id\":").Append(w.Id)
                  .Append(",\"w\":\"").Append(JsEscape(w.Word)).Append("\"")
                  .Append(",\"c\":\"").Append(JsEscape(w.Clue)).Append("\"")
                  .Append(",\"r\":").Append(w.Row)
                  .Append(",\"col\":").Append(w.Col)
                  .Append(",\"d\":\"").Append(w.Dir).Append("\"")
                  .Append(",\"cr\":").Append(w.ClueRow)
                  .Append(",\"cc\":").Append(w.ClueCol)
                  .Append(",\"a\":\"").Append(w.Arrow).Append("\"}");
            }
            sb.Append("]}");
            if (level < 100) sb.Append(",");
            sb.AppendLine();
        }

        sb.AppendLine("];");
        File.WriteAllText(outputPath, sb.ToString(), new UTF8Encoding(false));

        totalUniqueWords = allUsedSet.Count;
        return string.Format("SUCCESS! Lexicon={0}, Puzzles=100, TotalPlacedWords={1}, UniqueWordsUsed={2}",
            allEntries.Count, totalWordsAll, totalUniqueWords);
    }
}
"@

Add-Type -TypeDefinition $csharpCode -Language CSharp
$result = [CengelGenerator]::GenerateAll($lexiconPath, $outputPath)
Write-Output $result

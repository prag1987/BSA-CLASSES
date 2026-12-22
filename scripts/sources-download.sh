#!/bin/bash
# BSA Career: download free reference documents (not the NCERT class 1-8 textbooks) into Cloud Shell ~/sources.
# Internal reading only. Never commit or host these PDFs.
# Skip finished parts with: ONLY=up bash ...   (groups: policy, up)
# Run in Cloud Shell:  nohup bash ~/BSA-CLASSES/scripts/sources-download.sh > ~/sources/run.log 2>&1 &
set -u
ROOT="$HOME/sources"; mkdir -p "$ROOT"; IDX="$ROOT/index.csv"
[ -f "$IDX" ] || echo "group,title,class,url,file,status" > "$IDX"
UA="Mozilla/5.0"

# get group title class file url [url2 ...]  -> first URL that returns a real PDF wins
get() {
  local g="$1" t="$2" c="$3" f="$4"; shift 4
  local out="$ROOT/$g/$f"; mkdir -p "$ROOT/$g"
  if [ -s "$out" ] && head -c 5 "$out" | grep -q '%PDF'; then echo "$g,\"$t\",$c,$1,$g/$f,ok" >> "$IDX"; return; fi
  for u in "$@"; do
    k=""; case "$u" in *ncert.nic.in*) k="-k";; esac   # ncert.nic.in serves an incomplete cert chain
    curl -sL $k -m 300 -A "$UA" -o "$out.part" "$u"
    if [ -s "$out.part" ] && head -c 5 "$out.part" | grep -q '%PDF'; then
      mv "$out.part" "$out"; echo "OK   $g/$f"; echo "$g,\"$t\",$c,$u,$g/$f,ok" >> "$IDX"; return
    fi
  done
  rm -f "$out.part"; echo "FAIL $g/$f"; echo "$g,\"$t\",$c,$1,,failed" >> "$IDX"
}

N=https://ncert.nic.in/pdf
# 1. Curriculum frameworks and policy
get policy "NCF 2005 (English)" - ncf2005_en.pdf $N/nc-framework/nf2005-english.pdf https://cprindia.org/wp-content/uploads/2023/04/National-Curriculum-Framework-2005.pdf
get policy "NCF 2005 (Hindi)" - ncf2005_hi.pdf $N/nc-framework/nf2005-hindi.pdf
get policy "NCF-SE 2023 (English)" - ncf_se_2023_en.pdf $N/focus-group/NCF-SE_2023EN.pdf https://dsel.education.gov.in/sites/default/files/update/ncf_2023.pdf
get policy "NCF-SE 2023 (Hindi)" - ncf_se_2023_hi.pdf $N/focus-group/NCF-SE_2023HI.pdf
get policy "NCF-FS 2022 (Hindi)" - ncf_fs_2022_hi.pdf $N/focus-group/NCF-FS_2022HI.pdf
get policy "NEP 2020 (English)" - nep2020_en.pdf https://www.education.gov.in/sites/upload_files/mhrd/files/NEP_Final_English_0.pdf https://education.gov.in/sites/upload_files/mhrd/files/NEP_Final_English_0.pdf
get policy "NEP 2020 (Hindi)" - nep2020_hi.pdf https://education.gov.in/sites/upload_files/mhrd/files/nep_update/NEP_final_HI_0.pdf
get policy "RTE Act 2009" - rte_act_2009.pdf https://www.indiacode.nic.in/bitstream/123456789/4322/1/rte_goi_2009.pdf https://indiacode.nic.in/bitstream/123456789/2086/5/a2009-35.pdf
get policy "RTE section-wise rationale" - rte_rationale.pdf https://education.gov.in/hi/sites/upload_files/mhrd/files/upload_document/RTE_Section_wise_rationale_rev_0.pdf
get policy "RPwD Act 2016" - rpwd_act_2016.pdf https://indiacode.nic.in/bitstream/123456789/15939/1/the_rights_of_persons_with_disabilities_act%2C_2016.pdf https://indiacode.nic.in/bitstream/123456789/19406/1/rpwd_act_2016.pdf

# NCF 2005 position papers (NCERT moved these; try the known folders)
for p in "math:Teaching of Mathematics" "science:Teaching of Science" "social_sciences:Teaching of Social Sciences" "indian_languages:Teaching of Indian Languages" "english:Teaching of English" "special_ed_final1:Education of Children with Special Needs" "art_education:Arts, Music, Dance and Theatre" "health_and_physical_education:Health and Physical Education"; do
  f="${p%%:*}"; t="${p#*:}"
  get position_papers "NCF 2005 position paper: $t" - "$f.pdf" $N/focus-group/$f.pdf https://www.ncert.nic.in/html/pdf/schoolcurriculum/position_papers/$f.pdf https://ncert.nic.in/html/pdf/schoolcurriculum/position_papers/$f.pdf
done

# 2. Inclusive education (NCERT DEGSN, MoE)
get inclusive "Including Children with Special Needs (Primary Stage)" - including_cwsn_primary.pdf https://education.gov.in/hi/sites/upload_files/mhrd/files/upload_document/specialneeds.pdf
get inclusive "NCERT DEGSN: sms" - degsn_sms.pdf https://www.ncert.nic.in/degsn/pdf/sms.pdf
get inclusive "NCERT DEGSN: Inclusiveness" - degsn_inclusiveness.pdf https://www.ncert.nic.in/degsn/pdf/NonPrint/Inclusiveness.pdf
get inclusive "Index for Inclusive Schools" - index_inclusive_schools.pdf https://www.ncert.nic.in/degsn/pdf/IndexforInclusiveSchools.pdf

# 3. D.El.Ed study material (NIOS D.El.Ed, free, central govt) - stand-in for UP SCERT D.El.Ed books
if [ "$(curl -s -o /dev/null -m 20 -w '%{http_code}' https://nios.ac.in/dled)" = "000" ]; then
  echo "BLOCKED nios.ac.in (not reachable from Cloud Shell)"; echo "dled_nios,\"NIOS D.El.Ed blocks 501-510\",-,https://nios.ac.in/dled,,blocked" >> "$IDX"
else
for c in 501 502 503 504 505 506 507 508 509 510; do for b in 1 2 3 4; do
  get dled_nios "NIOS D.El.Ed course $c block $b" - "c${c}_block${b}.pdf" "https://nios.ac.in/media/documents/dled/Block${b}_${c}.pdf" "https://www.nios.ac.in/media/documents/dled/Block${b}_${c}.pdf"
done; done
fi
get dled_nios "UP NCERT state curriculum note (DEE)" - dee_uttarpradesh.pdf https://ncert.nic.in/dee/pdf/UttarPardesh.pdf

# 4. UP Basic Shiksha Parishad (SCERT UP) textbooks class 1-8 - archive.org mirror
mkdir -p "$ROOT/up_basic"
curl -s -m 120 https://archive.org/metadata/BasicEducationUPTextbooks -o "$ROOT/up_basic/_meta.json"
python3 - "$ROOT/up_basic/_meta.json" > "$ROOT/up_basic/_list.txt" <<'EOF'
import json,sys,urllib.parse
try: d=json.load(open(sys.argv[1]))
except Exception: sys.exit()
for f in d.get('files',[]):
    n=f['name']
    if n.lower().endswith('.pdf'): print(n)
EOF
while IFS= read -r name; do
  [ -z "$name" ] && continue
  enc=$(python3 -c "import urllib.parse,sys;print(urllib.parse.quote(sys.argv[1]))" "$name")
  safe=$(echo "$name" | tr '/' '_')
  get up_basic "$name" - "$safe" "https://archive.org/download/BasicEducationUPTextbooks/$enc"
done < "$ROOT/up_basic/_list.txt"
echo "UP list: $(wc -l < "$ROOT/up_basic/_list.txt") pdfs"

echo DONE; date
touch "$ROOT/DONE"

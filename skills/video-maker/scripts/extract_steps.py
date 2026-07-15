"""
Extract step texts from a video script.md file into individual .txt files.
Usage: python extract_steps.py <script.md> <output_dir>
Each step's text is saved as s01.txt, s02.txt, etc.
"""
import re, os, sys

def extract_steps(script_path, output_dir):
    os.makedirs(output_dir, exist_ok=True)
    with open(script_path, 'r', encoding='utf-8') as f:
        content = f.read()

    steps = re.split(r'## Step (\d+):', content)
    count = 0
    for i in range(1, len(steps), 2):
        num = steps[i].strip()
        text = re.split(r'\n## ', steps[i+1])[0].strip()
        text = re.sub(r'\s+', ' ', text)
        out = os.path.join(output_dir, f's{num.zfill(2)}.txt')
        with open(out, 'w', encoding='utf-8') as f:
            f.write(text)
        print(f's{num.zfill(2)}.txt: {len(text)} chars')
        count += 1
    return count

if __name__ == '__main__':
    if len(sys.argv) != 3:
        print(f'Usage: python {sys.argv[0]} <script.md> <output_dir>')
        sys.exit(1)
    n = extract_steps(sys.argv[1], sys.argv[2])
    print(f'\nExtracted {n} steps.')

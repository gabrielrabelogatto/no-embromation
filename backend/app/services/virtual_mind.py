import json
import re
from difflib import SequenceMatcher
import httpx

from app.config import settings
from app.models.schemas import (
    AnswerEvaluation,
    Challenge,
    CoachHelpResponse,
    CoachLesson,
    DifficultyLevel,
    ReportReviewItem,
    SessionReport,
    SkillBreakdown,
    TranscriptSegment,
)


STOPWORDS = {
    "the", "and", "that", "this", "with", "from", "your", "have", "what",
    "when", "where", "there", "their", "about", "would", "could", "should",
    "into", "just", "they", "them", "will", "been", "were", "more", "very",
    "then", "than", "some", "also", "only", "even", "right", "actually",
}

EXPRESSION_GUIDE: dict[str, dict[str, str]] = {
    "memorizing": {
        "meaning": "decorar / memorizar de forma mecanica",
        "why": "Nativos usam 'memorizing' quando falam de tentar guardar informacao repetindo sem contexto real.",
        "pronunciation": "Enfase na primeira silaba: ME-mo-rai-zing. O 'z' vibra bem.",
        "ex_en": "Stop memorizing isolated lists and listen to real scenes.",
        "ex_pt": "Pare de decorar listas isoladas e escute cenas reais.",
    },
    "expressions": {
        "meaning": "expressoes naturais do dia a dia",
        "why": "Em ingles, aprender blocos inteiros ('expressions') funciona melhor que traduzir palavra por palavra.",
        "pronunciation": "Fale 'eks-PRE-shanz', com a silaba PRE mais forte e o final bem leve.",
        "ex_en": "Movies are packed with everyday expressions.",
        "ex_pt": "Filmes sao cheios de expressoes do dia a dia.",
    },
    "recognize": {
        "meaning": "reconhecer / identificar de cara",
        "why": "Muito usado para falar quando voce bate o olho ou ouve algo e ja identifica o sentido.",
        "pronunciation": "RE-kog-naiz. A primeira silaba e a mais forte e o final soa como 'naiz'.",
        "ex_en": "I did not recognize that slang at first.",
        "ex_pt": "Eu nao reconheci aquela giria de primeira.",
    },
    "cramming": {
        "meaning": "estudar tudo correndo na vespera (dar um gas desesperado)",
        "why": "Gira super comum entre estudantes nativos quando deixam para estudar tudo em cima da hora.",
        "pronunciation": "KRE-ming, com som de 'e' aberto bem curto no comeco.",
        "ex_en": "Cramming the night before the test never works for me.",
        "ex_pt": "Estudar tudo correndo na noite antes da prova nunca funciona comigo.",
    },
    "translating": {
        "meaning": "traduzir mentalmente",
        "why": "Usado para descrever o habito de converter tudo pro portugues antes de responder.",
        "pronunciation": "trans-LEI-ting. O 't' no final costuma ficar bem suave no ingles americano.",
        "ex_en": "Eventually you stop translating every sentence in your head.",
        "ex_pt": "Com o tempo voce para de traduzir cada frase na sua cabeca.",
    },
    "practice": {
        "meaning": "pratica / colocar em acao",
        "why": "Aparece o tempo todo em expressoes como 'put into practice' (colocar em pratica).",
        "pronunciation": "PREK-tis. O 'a' tem som bem aberto, quase um 'e' curto.",
        "ex_en": "Let us put this new phrase into practice today.",
        "ex_pt": "Vamos colocar essa frase nova em pratica hoje.",
    },
}

SAMPLE_TRANSLATIONS: dict[str, str] = {
    "I used to think learning a new language meant memorizing endless grammar rules.":
        "Eu costumava achar que aprender um novo idioma significava decorar regras interminaveis de gramatica.",
    "Turns out, your brain picks up natural expressions way faster when you actually enjoy what you are watching.":
        "Acontece que seu cerebro absorve expressoes naturais muito mais rapido quando voce realmente curte o que esta assistindo.",
    "Whenever a speaker drops a phrase you do not recognize, pause right there and repeat it out loud.":
        "Sempre que alguem soltar uma frase que voce nao reconhece, pause na hora e repita em voz alta.",
    "Even ten focused minutes a day beats cramming for three hours once a month.":
        "Ate dez minutos focados por dia vencem estudar tudo correndo por tres horas uma vez por mes.",
    "Stick with it, pay attention to rhythm, and you will stop translating word by word in your head.":
        "Continue firme, preste atencao no ritmo e voce vai parar de traduzir palavra por palavra na cabeca.",
}


def compute_target_challenges(duration_minutes: int) -> int:
    if duration_minutes <= 5:
        return 4
    if duration_minutes <= 10:
        return 6
    if duration_minutes <= 15:
        return 8
    return 10


async def generate_challenges(
    title: str,
    segments: list[TranscriptSegment],
    duration_minutes: int,
    include_speaking: bool,
    level: DifficultyLevel,
) -> tuple[list[Challenge], str]:
    target_count = compute_target_challenges(duration_minutes)

    if settings.gemini_api_key:
        ai_challenges = await _generate_with_gemini(
            title=title,
            segments=segments,
            target_count=target_count,
            include_speaking=include_speaking,
            level=level,
        )
        if ai_challenges:
            return ai_challenges, f"gemini ({settings.gemini_model})"

    if settings.ollama_host:
        ai_challenges = await _generate_with_ollama(
            title=title,
            segments=segments,
            target_count=target_count,
            include_speaking=include_speaking,
            level=level,
        )
        if ai_challenges:
            return ai_challenges, f"ollama ({settings.ollama_model})"

    return (
        _generate_local_challenges(
            segments=segments,
            target_count=target_count,
            include_speaking=include_speaking,
            level=level,
        ),
        "mente-virtual-local",
    )


def _build_llm_prompt(
    title: str,
    segments: list[TranscriptSegment],
    target_count: int,
    include_speaking: bool,
    level: DifficultyLevel,
) -> str:
    transcript_lines = "\n".join(
        f"[{seg.start:.1f}s - {seg.start + seg.duration:.1f}s] {seg.text}"
        for seg in segments[:25]
    )
    allowed_types = "quiz, fill_blank, speaking" if include_speaking else "quiz, fill_blank"
    return (
        f'Voce e a Mente Virtual do app No Embromation, um tutor de ingles divertido, direto e didatico para brasileiros.\n'
        f'Crie exatamente {target_count} desafios simples e progressivos baseados nos trechos do video "{title}".\n'
        f"Nivel do aluno: {level}. Tipos permitidos: {allowed_types}. Nao use emojis.\n\n"
        f"Transcricao com timestamps:\n{transcript_lines}\n\n"
        "Retorne APENAS um JSON valido (lista de objetos) com estas chaves por item:\n"
        'id, order, type, skill_label, timestamp_start, timestamp_end, clip_excerpt, '
        'prompt_pt, question_en, options, expected_answer, hint_pt, explanation_pt, '
        'lesson (objeto com: translation_pt, focus_expression, focus_meaning_pt, '
        'why_natives_use_it_pt, pronunciation_tip_pt, extra_example_en, extra_example_pt).'
    )


async def _generate_with_gemini(
    title: str,
    segments: list[TranscriptSegment],
    target_count: int,
    include_speaking: bool,
    level: DifficultyLevel,
) -> list[Challenge] | None:
    scheme = "https"
    host = "generativelanguage.googleapis.com"
    url = (
        f"{scheme}://{host}/v1beta/models/"
        f"{settings.gemini_model}:generateContent?key={settings.gemini_api_key}"
    )
    prompt = _build_llm_prompt(title, segments, target_count, include_speaking, level)
    payload = {
        "contents": [{"parts": [{"text": prompt}]}],
        "generationConfig": {"responseMimeType": "application/json", "temperature": 0.4},
    }
    try:
        async with httpx.AsyncClient(timeout=25.0) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            data = resp.json()
            text = data["candidates"][0]["content"]["parts"][0]["text"]
            parsed = json.loads(text)
            return [Challenge.model_validate(item) for item in parsed]
    except Exception:
        return None


async def _generate_with_ollama(
    title: str,
    segments: list[TranscriptSegment],
    target_count: int,
    include_speaking: bool,
    level: DifficultyLevel,
) -> list[Challenge] | None:
    scheme = "http"
    host = settings.ollama_host.strip().rstrip("/")
    url = f"{scheme}://{host}/api/generate"
    prompt = _build_llm_prompt(title, segments, target_count, include_speaking, level)
    payload = {
        "model": settings.ollama_model,
        "prompt": prompt,
        "format": "json",
        "stream": False,
    }
    try:
        async with httpx.AsyncClient(timeout=35.0) as client:
            resp = await client.post(url, json=payload)
            resp.raise_for_status()
            raw = resp.json().get("response", "")
            parsed = json.loads(raw)
            if isinstance(parsed, dict) and "challenges" in parsed:
                parsed = parsed["challenges"]
            return [Challenge.model_validate(item) for item in parsed]
    except Exception:
        return None


def _pick_keyword(sentence: str) -> str:
    words = re.findall(r"[A-Za-z']+", sentence)
    candidates = [w for w in words if len(w) >= 5 and w.lower() not in STOPWORDS]
    if candidates:
        candidates.sort(key=len, reverse=True)
        return candidates[0]
    fallback = [w for w in words if len(w) >= 3]
    return fallback[0] if fallback else "practice"


def _build_distractors(correct: str, pool: list[str]) -> list[str]:
    clean_correct = correct.lower()
    extras = ["schedule", "actually", "meaning", "context", "rhythm", "focused", "natural", "phrase"]
    distractors: list[str] = []
    for word in pool + extras:
        if word.lower() != clean_correct and word.lower() not in [d.lower() for d in distractors]:
            distractors.append(word)
        if len(distractors) == 3:
            break
    options = [correct, *distractors]
    shift = len(correct) % len(options)
    return options[shift:] + options[:shift]


def _build_local_lesson(sentence: str, keyword: str) -> CoachLesson:
    guide = EXPRESSION_GUIDE.get(keyword.lower())
    translation = SAMPLE_TRANSLATIONS.get(
        sentence,
        f'Frase original do trecho focada no uso real de "{keyword}" em contexto falado.',
    )

    if guide:
        return CoachLesson(
            translation_pt=translation,
            focus_expression=keyword,
            focus_meaning_pt=guide["meaning"],
            why_natives_use_it_pt=guide["why"],
            pronunciation_tip_pt=guide["pronunciation"],
            extra_example_en=guide["ex_en"],
            extra_example_pt=guide["ex_pt"],
        )

    return CoachLesson(
        translation_pt=translation,
        focus_expression=keyword,
        focus_meaning_pt=f'Palavra-chave do trecho ("{keyword}") usada na fala natural do video.',
        why_natives_use_it_pt=(
            f'Em vez de traduzir isoladamente, observe como "{keyword}" conecta a ideia principal da frase.'
        ),
        pronunciation_tip_pt=(
            f'Ouca "{keyword}" no botao de audio devagar e repita em voz alta ligando com a palavra anterior.'
        ),
        extra_example_en=f'I heard someone say "{keyword}" in a video earlier today.',
        extra_example_pt=f'Eu ouvi alguem dizer "{keyword}" em um video hoje mais cedo.',
    )


def _generate_local_challenges(
    segments: list[TranscriptSegment],
    target_count: int,
    include_speaking: bool,
    level: DifficultyLevel,
) -> list[Challenge]:
    if not segments:
        return []

    word_pool: list[str] = []
    for seg in segments:
        for w in re.findall(r"[A-Za-z']+", seg.text):
            if len(w) >= 5 and w.lower() not in STOPWORDS:
                word_pool.append(w)

    challenges: list[Challenge] = []
    pattern = ["quiz", "fill_blank", "speaking"] if include_speaking else ["quiz", "fill_blank"]

    for idx in range(target_count):
        seg = segments[idx % len(segments)]
        challenge_type = pattern[idx % len(pattern)]
        keyword = _pick_keyword(seg.text)
        masked = re.sub(rf"\b{re.escape(keyword)}\b", "_____", seg.text, count=1)
        start = seg.start
        end = round(seg.start + seg.duration, 2)
        lesson = _build_local_lesson(seg.text, keyword)

        if challenge_type == "quiz":
            options = _build_distractors(keyword, word_pool)
            challenges.append(
                Challenge(
                    id=f"ch-{idx + 1}",
                    order=idx + 1,
                    type="quiz",
                    skill_label="Compreensao",
                    timestamp_start=start,
                    timestamp_end=end,
                    clip_excerpt=seg.text,
                    prompt_pt="Pergunta rapida: qual palavra completou a fala nesse trecho?",
                    question_en=masked,
                    options=options,
                    expected_answer=keyword,
                    hint_pt=f"Ouca o trecho entre {start:.0f}s e {end:.0f}s. A palavra tem {len(keyword)} letras.",
                    explanation_pt=f'O falante usa "{keyword}" aqui. Vamos destrinchar essa expressao agora.',
                    lesson=lesson,
                )
            )
        elif challenge_type == "fill_blank":
            challenges.append(
                Challenge(
                    id=f"ch-{idx + 1}",
                    order=idx + 1,
                    type="fill_blank",
                    skill_label="Listening",
                    timestamp_start=start,
                    timestamp_end=end,
                    clip_excerpt=seg.text,
                    prompt_pt="Pergunta rapida: digite a palavra que voce ouviu no espaco abaixo.",
                    question_en=masked,
                    options=[],
                    expected_answer=keyword,
                    hint_pt=f'Comeca com "{keyword[0].upper()}" e termina com "{keyword[-1].lower()}".',
                    explanation_pt=f'A palavra falada foi "{keyword}". Veja abaixo como usa-la sem travar.',
                    lesson=lesson,
                )
            )
        else:
            challenges.append(
                Challenge(
                    id=f"ch-{idx + 1}",
                    order=idx + 1,
                    type="speaking",
                    skill_label="Speaking",
                    timestamp_start=start,
                    timestamp_end=end,
                    clip_excerpt=seg.text,
                    prompt_pt="Sua vez de falar: imite o ritmo e a entonacao dessa frase do video.",
                    question_en=seg.text,
                    options=[],
                    expected_answer=seg.text,
                    hint_pt="Fale em voz natural, sem pausar entre cada palavra.",
                    explanation_pt=f'Treinar shadowing com esse trecho destrava sua fala no nivel {level}.',
                    lesson=lesson,
                )
            )

    return challenges


def _normalize(text: str) -> str:
    return re.sub(r"[^a-z0-9\s']", "", text.lower()).strip()


def evaluate_answer(challenge: Challenge, user_answer: str) -> AnswerEvaluation:
    expected_norm = _normalize(challenge.expected_answer)
    actual_norm = _normalize(user_answer)

    if not actual_norm:
        return AnswerEvaluation(
            challenge_id=challenge.id,
            is_correct=False,
            score=0,
            xp_earned=0,
            reaction_title_pt="Ops, faltou responder",
            feedback_pt="Tente responder ou rever o trecho antes de seguir.",
            ideal_answer=challenge.expected_answer,
            explanation_pt=challenge.explanation_pt,
        )

    if challenge.type in ("quiz", "fill_blank"):
        ratio = SequenceMatcher(None, expected_norm, actual_norm).ratio()
        if expected_norm == actual_norm:
            return AnswerEvaluation(
                challenge_id=challenge.id,
                is_correct=True,
                score=100,
                xp_earned=100,
                reaction_title_pt="Acertou em cheio!",
                feedback_pt="Seu ouvido pegou a palavra exata do trecho.",
                ideal_answer=challenge.expected_answer,
                explanation_pt=challenge.explanation_pt,
            )
        if ratio >= 0.85:
            return AnswerEvaluation(
                challenge_id=challenge.id,
                is_correct=True,
                score=85,
                xp_earned=80,
                reaction_title_pt="Quase perfeito!",
                feedback_pt=f'Voce acertou o som; a grafia exata e "{challenge.expected_answer}".',
                ideal_answer=challenge.expected_answer,
                explanation_pt=challenge.explanation_pt,
            )
        return AnswerEvaluation(
            challenge_id=challenge.id,
            is_correct=False,
            score=int(ratio * 40),
            xp_earned=25,
            reaction_title_pt="Quase la — vamos destravar!",
            feedback_pt=f'Voce colocou "{user_answer}", mas no trecho o falante disse "{challenge.expected_answer}".',
            ideal_answer=challenge.expected_answer,
            explanation_pt=challenge.explanation_pt,
        )

    similarity = SequenceMatcher(None, expected_norm, actual_norm).ratio()
    score = int(round(similarity * 100))
    is_correct = score >= 70
    if score >= 90:
        title = "Pronuncia afiada!"
        feedback = "O reconhecimento captou praticamente a frase inteira com clareza."
        xp = 120
    elif score >= 70:
        title = "Mandou bem!"
        feedback = "A frase saiu clara. Agora veja as dicas de ritmo para soar ainda mais natural."
        xp = 90
    else:
        title = "Bom aquecimento!"
        feedback = "Falar junto com video rapido exige repeticao. Use o audio devagar abaixo para treinar."
        xp = 35

    return AnswerEvaluation(
        challenge_id=challenge.id,
        is_correct=is_correct,
        score=score,
        xp_earned=xp,
        reaction_title_pt=title,
        feedback_pt=feedback,
        ideal_answer=challenge.expected_answer,
        explanation_pt=challenge.explanation_pt,
    )


async def generate_extra_help(
    challenge: Challenge, user_question: str
) -> CoachHelpResponse:
    """Provide deeper personalized help for the current clip."""
    clean_q = user_question.strip()

    if settings.gemini_api_key:
        scheme = "https"
        host = "generativelanguage.googleapis.com"
        url = (
            f"{scheme}://{host}/v1beta/models/"
            f"{settings.gemini_model}:generateContent?key={settings.gemini_api_key}"
        )
        prompt = (
            "Voce e a Mente Virtual do No Embromation, um tutor de ingles direto e amigavel.\n"
            f'Frase do video: "{challenge.clip_excerpt}"\n'
            f'Expressao foco: "{challenge.lesson.focus_expression}"\n'
            f'Duvida do aluno: "{clean_q or "Me explique essa frase passo a passo de forma bem facil."}"\n'
            "Responda em portugues sem emojis. Retorne JSON com chaves: "
            '"reply_pt" (explicacao clara em 2-3 frases) e "breakdown_items" (lista com 3 blocos curtos da frase explicados).'
        )
        payload = {
            "contents": [{"parts": [{"text": prompt}]}],
            "generationConfig": {"responseMimeType": "application/json", "temperature": 0.4},
        }
        try:
            async with httpx.AsyncClient(timeout=20.0) as client:
                resp = await client.post(url, json=payload)
                resp.raise_for_status()
                text = resp.json()["candidates"][0]["content"]["parts"][0]["text"]
                parsed = json.loads(text)
                return CoachHelpResponse(
                    challenge_id=challenge.id,
                    reply_pt=str(parsed.get("reply_pt", "")),
                    breakdown_items=[str(x) for x in parsed.get("breakdown_items", [])][:4],
                )
        except Exception:
            pass

    words = challenge.clip_excerpt.split()
    chunk_size = max(3, len(words) // 3)
    chunks = [
        " ".join(words[i : i + chunk_size])
        for i in range(0, len(words), chunk_size)
    ][:3]

    reply = (
        f'Sobre sua duvida ("{clean_q}"): foque primeiro no sentido geral da frase antes das palavras pequenas. '
        if clean_q
        else "Quebrei a frase em 3 blocos curtos para ficar muito mais facil de entender e falar sem enrolar. "
    )
    reply += (
        f'A peca central aqui e "{challenge.lesson.focus_expression}", que significa {challenge.lesson.focus_meaning_pt}. '
        f'{challenge.lesson.pronunciation_tip_pt}'
    )

    breakdown = [
        f'Bloco {i + 1}: "{chunk}" — leia em voz alta de uma vez, sem pausar entre as palavras.'
        for i, chunk in enumerate(chunks)
    ]

    return CoachHelpResponse(
        challenge_id=challenge.id,
        reply_pt=reply,
        breakdown_items=breakdown,
    )


def build_session_report(
    session_id: str,
    video_title: str,
    planned_minutes: int,
    elapsed_seconds: int,
    challenges: list[Challenge],
    answers: dict[str, tuple[str, AnswerEvaluation]],
) -> SessionReport:
    review_items: list[ReportReviewItem] = []
    skill_buckets: dict[str, list[int]] = {}
    key_expressions: list[str] = []

    for ch in challenges:
        if ch.clip_excerpt and ch.clip_excerpt not in key_expressions:
            key_expressions.append(ch.clip_excerpt)
        if ch.id in answers:
            raw_answer, evaluation = answers[ch.id]
            review_items.append(
                ReportReviewItem(
                    challenge_id=ch.id,
                    skill_label=ch.skill_label,
                    question_en=ch.question_en,
                    user_answer=raw_answer,
                    ideal_answer=evaluation.ideal_answer,
                    score=evaluation.score,
                    is_correct=evaluation.is_correct,
                    feedback_pt=evaluation.feedback_pt,
                )
            )
            skill_buckets.setdefault(ch.skill_label, []).append(evaluation.score)

    completed = len(review_items)
    total_score = int(round(sum(item.score for item in review_items) / completed)) if completed else 0
    correct_count = sum(1 for item in review_items if item.is_correct)
    accuracy = int(round((correct_count / completed) * 100)) if completed else 0

    skills = [
        SkillBreakdown(
            skill=skill,
            average_score=int(round(sum(scores) / len(scores))),
            completed=len(scores),
        )
        for skill, scores in skill_buckets.items()
    ]

    strengths = [
        f"Otimo desempenho em {s.skill} ({s.average_score}% de aproveitamento)."
        for s in skills
        if s.average_score >= 75
    ] or ["Voce completou a sessao e treinou ouvido com material real em ingles."]

    next_steps = [
        f"Reforcar {s.skill} revendo os trechos em velocidade 0.75x antes de responder."
        for s in skills
        if s.average_score < 75
    ] or ["Suba o nivel na proxima sessao ou ative o modo Speaking para aumentar o desafio."]

    if total_score >= 85:
        summary = "Sessao muito forte. Voce acompanhou o ritmo real do video com alta precisao."
    elif total_score >= 60:
        summary = "Boa evolucao. Voce ja entende boa parte do contexto e agora precisa polir detalhes de escuta."
    else:
        summary = "Otimo aquecimento. Videos reais sao rapidos mesmo; repetir esses trechos curtos vai destravar seu ouvido."

    return SessionReport(
        session_id=session_id,
        video_title=video_title,
        total_score=total_score,
        accuracy_percent=accuracy,
        completed_challenges=completed,
        total_challenges=len(challenges),
        elapsed_seconds=elapsed_seconds,
        planned_minutes=planned_minutes,
        summary_pt=summary,
        strengths_pt=strengths,
        next_steps_pt=next_steps,
        key_expressions=key_expressions[:6],
        skills=skills,
        review=review_items,
    )

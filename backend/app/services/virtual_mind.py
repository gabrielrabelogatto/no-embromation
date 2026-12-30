import json
import re
from difflib import SequenceMatcher
import httpx

from app.config import settings
from app.models.schemas import (
    AnswerEvaluation,
    Challenge,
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
        f'Voce e a Mente Virtual do app No Embromation, um tutor de ingles pratico para brasileiros.\n'
        f'Crie exatamente {target_count} desafios baseados nos trechos do video "{title}".\n'
        f"Nivel do aluno: {level}.\n"
        f"Tipos permitidos: {allowed_types}.\n"
        "Nao use emojis.\n\n"
        f"Transcricao com timestamps:\n{transcript_lines}\n\n"
        "Retorne APENAS um JSON valido (lista de objetos) com exatamente estas chaves por item:\n"
        'id, order, type, skill_label, timestamp_start, timestamp_end, clip_excerpt, '
        'prompt_pt, question_en, options, expected_answer, hint_pt, explanation_pt.'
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
                    prompt_pt="Assista ao trecho e escolha a palavra que completa a fala original com precisao.",
                    question_en=masked,
                    options=options,
                    expected_answer=keyword,
                    hint_pt=f"Preste atencao no trecho entre {start:.0f}s e {end:.0f}s. A palavra tem {len(keyword)} letras.",
                    explanation_pt=f'No trecho, o falante usa "{keyword}" dentro da frase: "{seg.text}".',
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
                    prompt_pt="Ouca o trecho com atencao e digite exatamente a palavra que falta na frase.",
                    question_en=masked,
                    options=[],
                    expected_answer=keyword,
                    hint_pt=f'Comeca com "{keyword[0].upper()}" e termina com "{keyword[-1].lower()}".',
                    explanation_pt=f'A palavra correta e "{keyword}". Reveja o trecho para fixar como ela soa na fala natural.',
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
                    prompt_pt="Ative o microfone e repita a frase abaixo imitando a entonacao e o ritmo do video.",
                    question_en=seg.text,
                    options=[],
                    expected_answer=seg.text,
                    hint_pt="Fale em voz natural, conectando as palavras sem pausar demais.",
                    explanation_pt=f'Treinar shadowing com "{seg.text}" ajuda seu ouvido e sua pronuncia no nivel {level}.',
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
            feedback_pt="Nenhuma resposta foi detectada. Tente novamente ou reveja o trecho do video.",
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
                feedback_pt="Na mosca. Voce captou a palavra exata no contexto do video.",
                ideal_answer=challenge.expected_answer,
                explanation_pt=challenge.explanation_pt,
            )
        if ratio >= 0.85:
            return AnswerEvaluation(
                challenge_id=challenge.id,
                is_correct=True,
                score=85,
                feedback_pt=f'Quase perfeito (pequena diferenca de grafia). A forma exata e "{challenge.expected_answer}".',
                ideal_answer=challenge.expected_answer,
                explanation_pt=challenge.explanation_pt,
            )
        return AnswerEvaluation(
            challenge_id=challenge.id,
            is_correct=False,
            score=int(ratio * 40),
            feedback_pt=f'Ainda nao. Voce respondeu "{user_answer}", mas no trecho aparece "{challenge.expected_answer}".',
            ideal_answer=challenge.expected_answer,
            explanation_pt=challenge.explanation_pt,
        )

    similarity = SequenceMatcher(None, expected_norm, actual_norm).ratio()
    score = int(round(similarity * 100))
    is_correct = score >= 70
    if score >= 90:
        feedback = "Pronuncia e ritmo excelentes. O reconhecimento captou praticamente a frase inteira."
    elif score >= 70:
        feedback = "Mandou bem. A frase ficou clara; vale repetir mais uma vez para polir as conexoes."
    else:
        feedback = "Bom comeco. Reveja o trecho para ouvir a entonacao e tente falar a frase em blocos curtos."

    return AnswerEvaluation(
        challenge_id=challenge.id,
        is_correct=is_correct,
        score=score,
        feedback_pt=feedback,
        ideal_answer=challenge.expected_answer,
        explanation_pt=challenge.explanation_pt,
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
        f"Reforcar {s.skill} revendo os trechos em velocidade 0.85x antes de responder."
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

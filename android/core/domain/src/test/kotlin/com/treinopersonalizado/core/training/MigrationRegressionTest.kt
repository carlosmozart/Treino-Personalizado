package com.treinopersonalizado.core.training

import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Test

class MigrationRegressionTest {
    @Test fun assistedAndRotation() {
        val ex = PlanExercise("g", "Barra Fixa Assistida (Gravitron)", 3, 10, 30.0, follows531 = true, trainingMax = 30.0)
        assertFalse(Cycle.follows(ex))
        val plan = Plan("p", mapOf(Weekday.MON to listOf(ex)), rotation = Rotation(List(14) { null }, 3))
        assertEquals(listOf(Weekday.MON), Rotations.slots(plan))
        assertEquals(Weekday.MON, Rotations.state(plan, emptyList())?.next)
    }

    @Test fun timedSetsDoNotEndPause() {
        val e = Entry("Supino Reto", Mode.REPS, List(3) { TrainingSet(12, 40.0) })
        val old = Workout("a", "2026-08-03", listOf(e))
        val recent = Workout("b", "2026-10-12", listOf(e.copy(mode = Mode.TIME)))
        val result = Progression.suggest(listOf(old, recent), e.key, Target(3, 12, 40.0, repMin = 8, increment = 5.0), "2026-10-15")
        assertEquals(73, result?.pause?.days)
        assertEquals(Reason.RETURN_AFTER_PAUSE, result?.reason)
    }
}

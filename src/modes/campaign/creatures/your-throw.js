// Your ball, as a creature that takes it from you must know it. There is only ever the one, and the
// glove throws the same ball again after a catch, so it takes the ball and the time it was let go,
// by you or by the creature, to tell one throw from the next.

export const yourBall = (balls) => balls.find((b) => b.owner === 'you' && !b.gone)
export const throwOf = (ball) => ({ ball, at: ball.releasedAt })
export const still = (known, ball) => !!ball && known?.ball === ball && known.at === ball.releasedAt

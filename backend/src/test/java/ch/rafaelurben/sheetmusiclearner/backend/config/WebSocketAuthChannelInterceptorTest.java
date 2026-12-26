/* (C) 2026 - Rafael Urben */
package ch.rafaelurben.sheetmusiclearner.backend.config;

import static org.junit.jupiter.api.Assertions.assertThrows;
import static org.mockito.Mockito.*;

import ch.rafaelurben.sheetmusiclearner.backend.exceptions.InsufficientPermissionException;
import ch.rafaelurben.sheetmusiclearner.backend.model.User;
import ch.rafaelurben.sheetmusiclearner.backend.service.PieceService;
import ch.rafaelurben.sheetmusiclearner.backend.service.RoomService;
import ch.rafaelurben.sheetmusiclearner.backend.service.RoomUserService;
import ch.rafaelurben.sheetmusiclearner.backend.service.UserService;
import ch.rafaelurben.sheetmusiclearner.backend.testsupport.TestUsers;
import ch.rafaelurben.sheetmusiclearner.backend.utils.JwtUtils;
import java.util.UUID;
import org.junit.jupiter.api.Test;
import org.mockito.InOrder;
import org.springframework.messaging.Message;
import org.springframework.messaging.MessageChannel;
import org.springframework.messaging.simp.stomp.StompCommand;
import org.springframework.messaging.simp.stomp.StompHeaderAccessor;
import org.springframework.messaging.support.MessageBuilder;
import org.springframework.security.core.Authentication;
import org.springframework.security.oauth2.jwt.JwtDecoder;

class WebSocketAuthChannelInterceptorTest {

  private final JwtDecoder jwtDecoder = mock(JwtDecoder.class);
  private final PieceService pieceService = mock(PieceService.class);
  private final RoomService roomService = mock(RoomService.class);
  private final RoomUserService roomUserService = mock(RoomUserService.class);
  private final UserService userService = mock(UserService.class);
  private final MessageChannel channel = mock(MessageChannel.class);

  private final WebSocketAuthChannelInterceptor interceptor =
      new WebSocketAuthChannelInterceptor(
          jwtDecoder,
          JwtUtils.createJwtAuthenticationConverter(),
          pieceService,
          roomService,
          roomUserService,
          userService);

  private Message<byte[]> createSubscribeMessage(String destination, Authentication auth) {
    StompHeaderAccessor accessor = StompHeaderAccessor.create(StompCommand.SUBSCRIBE);
    accessor.setDestination(destination);
    accessor.setSessionId("session-1");
    accessor.setSubscriptionId("sub-1");
    accessor.setUser(auth);
    return MessageBuilder.createMessage(new byte[0], accessor.getMessageHeaders());
  }

  @Test
  void testSubscribeRoomChecksAccessBeforeCreatingRoomUser() {
    UUID roomId = UUID.randomUUID();
    User user = TestUsers.createUser(UUID.randomUUID());
    Authentication auth = mock(Authentication.class);
    when(userService.getUserEntity(auth)).thenReturn(user);

    Message<byte[]> message = createSubscribeMessage("/topic/room." + roomId, auth);

    interceptor.preSend(message, channel);

    InOrder order = inOrder(roomService, roomUserService);
    order.verify(roomService).ensureReadableByUser(user, roomId);
    order.verify(roomUserService).createRoomUser(roomId, user);
  }

  @Test
  void testSubscribeRoomDeniedDoesNotCreateRoomUser() {
    UUID roomId = UUID.randomUUID();
    User user = TestUsers.createUser(UUID.randomUUID());
    Authentication auth = mock(Authentication.class);
    when(userService.getUserEntity(auth)).thenReturn(user);
    doThrow(new InsufficientPermissionException("Denied"))
        .when(roomService)
        .ensureReadableByUser(user, roomId);

    Message<byte[]> message = createSubscribeMessage("/topic/room." + roomId, auth);

    assertThrows(
        InsufficientPermissionException.class, () -> interceptor.preSend(message, channel));
    verify(roomUserService, never()).createRoomUser(roomId, user);
  }
}

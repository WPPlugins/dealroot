<?php
/**
 * Attribution tags in notification emails.
 *
 * @package Dealroot
 */

namespace Dealroot;

defined( 'ABSPATH' ) || exit;

/**
 * Replaces {dealroot_attribution}, {dealroot_channel}, {dealroot_source} and {dealroot_campaign}
 * in any email sent during a form submission, whichever form plugin sends it.
 */
class Mail_Tags {

	/**
	 * Hooks.
	 */
	public function register() {
		add_filter( 'wp_mail', array( $this, 'replace' ) );
	}

	/**
	 * Replaces the tags in the message and subject.
	 *
	 * @param array $mail wp_mail() arguments.
	 * @return array
	 */
	public function replace( $mail ) {
		$message = (string) ( $mail['message'] ?? '' );
		$subject = (string) ( $mail['subject'] ?? '' );

		if ( false === strpos( $message . $subject, '{dealroot_' ) && false === strpos( $message . $subject, '[dealroot_' ) ) {
			return $mail;
		}

		$columns = Attribution::to_columns( Attribution::from_request() );
		$summary = Attribution::summary_text();
		$is_html = $this->is_html( $mail );

		$values = array(
			'attribution' => $is_html ? nl2br( esc_html( $summary ) ) : $summary,
			'channel'     => Attribution::channel_label( $columns['channel'] ?? '' ),
			'source'      => $columns['source'] ?? '',
			'campaign'    => $columns['campaign'] ?? '',
		);

		$search  = array();
		$replace = array();
		foreach ( $values as $key => $value ) {
			array_push( $search, '{dealroot_' . $key . '}', '[dealroot_' . $key . ']' );
			array_push( $replace, $value, $value );
		}

		$mail['message'] = str_replace( $search, $replace, $message );
		$mail['subject'] = str_replace( $search, array_map( 'wp_strip_all_tags', $replace ), $subject );

		return $mail;
	}

	/**
	 * Whether the email is sent as HTML.
	 *
	 * @param array $mail wp_mail() arguments.
	 * @return bool
	 */
	private function is_html( array $mail ) {
		$headers = $mail['headers'] ?? '';
		$headers = is_array( $headers ) ? implode( "\n", $headers ) : (string) $headers;

		if ( false !== stripos( $headers, 'text/html' ) ) {
			return true;
		}

		// phpcs:ignore WordPress.NamingConventions.PrefixAllGlobals.NonPrefixedHooknameFound -- Core filter, read to learn the content type wp_mail() will use.
		if ( 'text/html' === apply_filters( 'wp_mail_content_type', 'text/plain' ) ) {
			return true;
		}

		return (bool) preg_match( '/<(br|p|div|table)\b/i', (string) ( $mail['message'] ?? '' ) );
	}
}
